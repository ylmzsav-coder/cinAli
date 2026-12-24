/**
 * Çevrimiçi masalar: oyunu sunucu yönetir.
 *
 * Firestore:
 *  tables/{id}                 herkese açık görünüm (ıstakalar ve deste gizli) + masa bilgisi
 *  tables/{id}/hands/{uid}     her oyuncunun kendi ıstakası (yalnızca kendisi okur)
 *  tables/{id}/server/state    tam oyun durumu (yalnızca sunucu)
 *  users/{uid}.activeTable     oyuncunun oturduğu masa
 *
 * Firestore iç içe dizileri desteklemediği için oyun durumu ve görünüm JSON
 * metni olarak saklanır.
 */
import { FieldValue, type Transaction } from "firebase-admin/firestore";
import { onCall } from "firebase-functions/v2/https";
import { LANGS, LangCode } from "../../src/game/lang";
import { assertNotBanned } from "./admin";
import { blockedWithAny } from "./blocks";
import { TableConfig, gameOf, idleRefundDenied, isChatType, joinableTableById, privateTableById, rateAllows, rateTooHigh, ratePercent, tableById } from "../../src/economy/tables";
import { IS_EMULATOR, WalletDoc, applyTx, db, fail, uidOf, walletRef } from "./common";
import { cleanName } from "./profanity";
import { type PublicView, type SeatInfo } from "../../src/online/view";
import { gameFor } from "./games";
import { pushAfterAsync } from "./push";

/** Masanın başlamadan önce oyuncu beklediği süre (19 × 2 = 38 sn). */
export const WAIT_MS = 38_000;
/** İki kişilik masada rastgele eşleşme: çevrimiçi rakip için bekleme süresi (38 sn). */
export const TWO_WAIT_MS = 38_000;
/**
 * Bekleyen oyun (arkadaşla, iki kişilik): hamle başına 36 saat. Masa sunucuda durur; oyuncu çıkıp
 * başka oyun oynayabilir. İlk hamleyi daveti kabul eden yapar. Süresinde hamle yapılmazsa oyun hemen
 * biter: hamle yapmayan kaybeder, rakibi ödülü alır (kullanıcının isteğiyle, Aralık 2026).
 */
export const ASYNC_MOVE_MS = 36 * 3600_000;
/** Bir oyuncunun aynı anda en çok bekleyen oyunu. */
export const ASYNC_MAX = 10;
/** Bekleyen oyun daveti: arkadaşın katılması için süre (3 gün). */
export const ASYNC_INVITE_MS = 3 * 24 * 3600_000;
/** Ağ gecikmesi için ek süre. */
const GRACE_MS = 1_500;
/** Boşalan koltuğun izleyicilere açık kaldığı süre. */
const BOT_NAMES = ["Bot Ada", "Bot Deniz", "Bot Kaan", "Bot Ece", "Bot Arda", "Bot Lale"];

// ---- Veri tipleri -------------------------------------------------------
export interface TableDoc {
  type: string;
  /** Özel (arkadaş) masası: rastgele eşleşmeye kapalı, kurucu başlatır. */
  private: boolean;
  /** Özel masanın davet kodu. */
  code: string | null;
  lang: LangCode;
  status: "waiting" | "playing" | "finished" | "abandoned";
  seats: SeatInfo[];
  /** Masadaki gerçek oyuncular (güvenlik kuralları için). */
  uids: string[];
  createdAt: number;
  startAt: number;
  /** Sıradaki insan oyuncunun ya da el arasının son anı (ms). */
  deadline: number | null;
  version: number;
  /** PublicView JSON. */
  view: string | null;
  payouts?: Record<string, number>;
  /** Bekleyen oyun: hamle 36 saat; oyuncunun aktif masası (activeTable) sayılmaz. */
  async?: boolean;
  /** Sırası gelen insan oyuncu (bekleyen oyunlarda "Sıra sende" için); el arasında ya da bitince null. */
  turnUid?: string | null;
  /** Masayı izleyenler (arkadaşlar). */
}

const tableRef = (id: string) => db.collection("tables").doc(id);
const stateRef = (id: string) => tableRef(id).collection("server").doc("state");
const handRef = (id: string, uid: string) => tableRef(id).collection("hands").doc(uid);
const userRef = (uid: string) => db.collection("users").doc(uid);
/** Profilim → Aktif oyunlarım → Bitenler: biten bekleyen oyunun oyuncu başına kaydı. */
const asyncDoneRef = (uid: string, id: string) => userRef(uid).collection("asyncDone").doc(id);
const ASYNC_DONE_MAX = 30;
type AsyncResult = "won" | "lost" | "draw";
/** Biten bekleyen oyunu oyuncunun Bitenler listesine yazar (reason: süre doldu / masadan kalktı). */
function recordAsyncDone(t: Transaction, uid: string, id: string, table: TableDoc, seat: number, result: AsyncResult, reason: "timeout" | "left" | "oppTimeout" | "oppLeft" | null, payout = 0) {
  const opp = table.seats.find((_, i) => i !== seat);
  t.set(asyncDoneRef(uid, id), {
    type: table.type,
    opponent: opp?.name ?? null,
    oppUid: opp?.uid ?? opp?.was ?? null,
    result, reason, payout, at: Date.now(),
  });
}

/** Masa ayarı (sürmekte olan eski masa türleri dahil). */
function configFor(type: unknown): TableConfig {
  const c = tableById(type as string);
  if (!c) fail("badRequest", {}, "invalid-argument");
  return c;
}
/** Özel masa kurma: güncel masalar ve yalnızca davetle açılan Sosyete Özel (iki kişilik). */
function privateConfig(type: unknown): TableConfig {
  const c = privateTableById(type as string);
  // Word 101 kaldırıldı (kullanıcının kararı, 24.12.2026): yeni masa açılmaz; süren oyunlar biter
  if (!c || c.game === "w101") fail("badRequest", {}, "invalid-argument");
  return c;
}
/** Yeni oturma: yalnızca güncel masa türleri (kaldırılan türlere yeni oyun açılmaz). */
function joinableConfig(type: unknown): TableConfig {
  const c = joinableTableById(type as string);
  if (!c || c.game === "w101") fail("badRequest", {}, "invalid-argument");
  return c;
}

/** Sosyete giriş şartı: başarı oranı en az %76 (sunucudaki istatistiğe göre). */
function requireRate(cfg: TableConfig, user: FirebaseFirestore.DocumentData) {
  const played = Number(user.gamesPlayed ?? 0), won = Number(user.gamesWon ?? 0);
  const rate = ratePercent(won, played);
  // Teke Tek ve Sosyete için ayrı uyarı metni (masa adı ve şart)
  // Üst sınır: Sosyete oyuncusu Çarli/Çayhane'ye, Fifty Cent oyuncusu Çayhane'ye oturamaz
  if (rateTooHigh(cfg, rate, played)) fail("rateTooHigh", { rate, won, played });
  if (!rateAllows(cfg, rate, played)) fail(cfg.id.startsWith("ozel") ? "rateTooLowOzel" : cfg.id.startsWith("carli") ? "rateTooLowCarli" : "rateTooLow", { need: cfg.minRate ?? 0, rate, won, played });
}


function langOf(v: unknown): LangCode {
  if (typeof v === "string" && v in LANGS && LANGS[v as LangCode].playable) return v as LangCode;
  return fail("badRequest", {}, "invalid-argument");
}

// ---- Oyun ilerletme -----------------------------------------------------
/** Sıra insana gelene (veya el/oyun bitene) kadar botları oynatır. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type GameState = any;
function runBots(state: GameState, cfg: TableConfig): GameState {
  return gameFor(cfg).runBots(state, cfg);
}

function deadlineFor(state: GameState, now: number, cfg: TableConfig): number | null {
  return gameFor(cfg).deadline(state, now, cfg);
}

/** Oyuncu hamlelerinin yarısından azını kendisi yaptı mı (geri kalanı süre dolumuyla otomatik). */
function idleSeat(seat: SeatInfo): boolean {
  return idleRefundDenied(seat.manual ?? 0, seat.auto ?? 0);
}
/** Sırası süre dolumuyla otomatik oynanan insan oyuncunun sayacını artırır. */
function countAuto(table: TableDoc, state: GameState) {
  const G = gameFor(configFor(table.type));
  const i = G.current(state);
  if (G.awaiting(state) && table.seats[i]?.uid && !table.seats[i].bot) {
    table.seats = table.seats.map((x, k) => (k === i ? { ...x, auto: (x.auto ?? 0) + 1, autoStreak: (x.autoStreak ?? 0) + 1 } : x));
  }
}

/** Oyun bittiyse insan oyunculara ödül öder (bir kez). Bot payları kasada kalır. */
async function settle(t: Transaction, table: TableDoc, state: GameState, wallets: Map<string, WalletDoc>) {
  const cfg = configFor(table.type);
  const payouts: Record<string, number> = {};
  // Kimse bitiremedi: kaybeden yok, giriş ücreti kesintisiz iade.
  // Sohbetli odalarda (Sosyete, Fifty Cent) hamlelerinin en az yarısını kendisi yapmayan (çoğu süre
  // dolunca otomatik oynanan) oyuncunun girişi iade edilmez: çipi yanar.
  const G = gameFor(cfg);
  if (G.noWinner(state)) {
    const chat = isChatType(table.type);
    table.seats.forEach((seat) => {
      if (!seat.uid) return;
      if (chat && idleSeat(seat)) {
        payouts[seat.uid] = 0;
        return;
      }
      payouts[seat.uid] = cfg.entry;
      const w = wallets.get(seat.uid);
      if (w) wallets.set(seat.uid, applyTx(t, seat.uid, w, cfg.entry, "iade", cfg.id));
    });
    return payouts;
  }
  table.seats.forEach((seat, i) => {
    if (!seat.uid) return;
    const amount = G.payout(cfg, state, i);
    payouts[seat.uid] = amount;
    const w = wallets.get(seat.uid);
    if (amount > 0 && w) wallets.set(seat.uid, applyTx(t, seat.uid, w, amount, "masa-odul", cfg.id));
  });
  return payouts;
}

/**
 * Masanın son durumunu yazar: açık görünüm, ıstakalar, gizli durum.
 * Oyun bittiyse ödülleri öder ve oyuncuların aktif masasını temizler.
 */
/**
 * Oynanan oyun sayacı: toplam (gamesPlayed) ve oyun türüne göre (byGame.okey / uzay / cifte / pisti).
 * Oyun türü sayısı "en çok oynadığı oyun" içindir: en çok Pişti oynayan, başarı oranı listesine giremez (leaders.ts).
 */
function playedInc(cfg: TableConfig) {
  return { gamesPlayed: FieldValue.increment(1), byGame: { [gameOf(cfg)]: FieldValue.increment(1) } };
}

async function persist(t: Transaction, id: string, table: TableDoc, state: GameState, wallets: Map<string, WalletDoc>) {
  const now = Date.now();
  const G = gameFor(configFor(table.type));
  const cfg = configFor(table.type);
  const cur = !G.over(state) && G.awaiting(state) ? table.seats[G.current(state)] : undefined;
  const human = !!cur?.uid && !cur.bot;
  let deadline = deadlineFor(state, now, cfg);
  // Bekleyen oyunda insan oyuncunun hamle süresi 36 saat (el arası kısa kalır)
  if (table.async && deadline !== null && human) deadline = now + ASYNC_MOVE_MS;
  const next: TableDoc = { ...table, version: table.version + 1, deadline, turnUid: human ? cur!.uid : null };
  if (G.over(state) && table.status === "playing") {
    next.status = "finished";
    next.payouts = await settle(t, table, state, wallets);
    // Başarı oranı: ilk bitiren kazanır, diğerleri kaybeder; kimse bitiremediyse sayılmaz
    for (const uid of table.uids) {
      const seat = table.seats.findIndex((s) => s.uid === uid);
      const outcome = seat >= 0 ? G.outcome(state, seat) : null;
      // Toplam kazanılan çip: masadan kazanılan ödül (kimse bitiremeyince yapılan iade sayılmaz)
      const won = !G.noWinner(state) ? next.payouts?.[uid] ?? 0 : 0;
      t.set(userRef(uid), {
        // Bekleyen oyun aktif masa sayılmaz: oyuncunun o an oturduğu canlı masa silinmesin
        ...(table.async ? {} : { activeTable: null }),
        ...(outcome ? { ...playedInc(cfg), ...(outcome === "won" ? { gamesWon: FieldValue.increment(1) } : {}) } : {}),
        ...(won > 0 ? { chipsWon: FieldValue.increment(won) } : {}),
      }, { merge: true });
      if (table.async && seat >= 0) {
        const opp = table.seats.find((_, i) => i !== seat);
        const result: AsyncResult = G.noWinner(state) ? "draw" : outcome ?? ((next.payouts?.[uid] ?? 0) > cfg.entry ? "won" : "lost");
        const reason = table.seats[seat].timedOut ? "timeout" : opp?.timedOut ? "oppTimeout" : opp?.was ? (opp.left ? "oppLeft" : "oppTimeout") : null;
        recordAsyncDone(t, uid, id, table, seat, result, reason, next.payouts?.[uid] ?? 0);
      }
    }
  }
  next.view = JSON.stringify(G.view(state, next.seats));
  t.set(tableRef(id), next);
  t.set(stateRef(id), { json: JSON.stringify(state) });
  table.seats.forEach((seat, i) => {
    if (seat.uid) t.set(handRef(id, seat.uid), { seat: i, rack: G.rack(state, i), version: next.version });
  });
}

/** Bir masanın hem açık belgesini hem gizli durumunu okur (işlem içinde). */
async function load(t: Transaction, id: string) {
  const [tSnap, sSnap] = await Promise.all([t.get(tableRef(id)), t.get(stateRef(id))]);
  if (!tSnap.exists) fail("tableNotFound", {}, "not-found");
  const table = tSnap.data() as TableDoc;
  const state = sSnap.exists ? (JSON.parse(sSnap.data()!.json) as GameState) : null;
  return { table, state };
}

async function walletsOf(t: Transaction, uids: string[]) {
  const snaps = await Promise.all(uids.map((u) => t.get(walletRef(u))));
  const m = new Map<string, WalletDoc>();
  snaps.forEach((s, i) => s.exists && m.set(uids[i], s.data() as WalletDoc));
  return m;
}

/**
 * Bekleyen masayı botlarla doldurup başlatır. starter verilirse ilk hamleyi o koltuk yapar
 * (bekleyen oyunda daveti kabul eden): başlayanı o koltuk olan ilk tohum seçilir.
 */
function startGame(table: TableDoc, seed: number, starter?: number): { table: TableDoc; state: GameState } {
  const seats = table.seats.slice();
  let b = seed % BOT_NAMES.length;
  const cfg = configFor(table.type);
  const size = cfg.players ?? 4;
  while (seats.length < size) seats.push({ uid: null, name: BOT_NAMES[b++ % BOT_NAMES.length], bot: true });
  const G = gameFor(cfg);
  let state = G.create(seats, cfg, seed, table.lang);
  for (let k = 1; starter !== undefined && G.current(state) !== starter && k < 64; k++) state = G.create(seats, cfg, (seed + k) % 1_000_000, table.lang);
  state = runBots(state, cfg);
  return { table: { ...table, seats, status: "playing" }, state };
}

// ---- Çağrılabilir fonksiyonlar -----------------------------------------
/** Karışmayan, okunaklı davet kodu (0/O, 1/I yok). */
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function newCode(): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return s;
}

/** Oyuncunun başarı oranı (yüzde): koltukta gösterilir (avatarın altında). */
function rateOfUser(u: { gamesWon?: number; gamesPlayed?: number }): number {
  return ratePercent(u.gamesWon ?? 0, u.gamesPlayed ?? 0);
}

/** Oyuncu zaten bir masadaysa o masanın kimliği. */
async function activeTableOf(t: Transaction, uid: string): Promise<string | null> {
  const user = (await t.get(userRef(uid))).data() ?? {};
  if (!user.activeTable) return null;
  const st = (await t.get(tableRef(user.activeTable))).data()?.status;
  return st === "waiting" || st === "playing" ? user.activeTable : null;
}

/** Oyuncunun sürmekte olan bekleyen oyunları (bekleyen davetler dahil). */
const myAsyncTables = (uid: string) => db.collection("tables").where("uids", "array-contains", uid).where("async", "==", true).limit(50);
const liveStatus = (s: unknown) => s === "waiting" || s === "playing";

/** Aynı anda en çok 10 bekleyen oyun (işlem içinde, yazmalardan önce). */
async function assertAsyncRoom(t: Transaction, uid: string) {
  const mine = await t.get(myAsyncTables(uid));
  if (mine.docs.filter((d) => liveStatus(d.data().status)).length >= ASYNC_MAX) fail("asyncLimit", { n: ASYNC_MAX });
}

/**
 * Aktif oyunlarım (bekleyen oyunlar): rakip, oyun türü, sıra kimde, kalan süre.
 * Sırası gelenler üstte; davet bekleyenler en altta.
 */
export const asyncGames = onCall(async (req) => {
  const uid = uidOf(req);
  const snap = await myAsyncTables(uid).get();
  const list = snap.docs.filter((d) => liveStatus(d.data().status)).map((d) => {
    const tb = d.data() as TableDoc & { invited?: Record<string, string> };
    const opp = tb.seats.find((x) => x.uid !== uid);
    return {
      id: d.id,
      type: tb.type,
      status: tb.status,
      opponent: opp?.name ?? Object.values(tb.invited ?? {})[0] ?? null,
      oppBot: !!opp?.bot,
      myTurn: tb.status === "playing" && (tb.turnUid === uid || !tb.turnUid),
      deadline: tb.status === "playing" ? tb.deadline : null,
      host: tb.seats[0]?.uid === uid,
      code: tb.status === "waiting" ? tb.code : null,
    };
  });
  list.sort((a, b) => Number(b.myTurn) - Number(a.myTurn) || Number(a.status === "waiting") - Number(b.status === "waiting") || (a.deadline ?? Infinity) - (b.deadline ?? Infinity));
  // Bitenler: en yeni 30 oyun (fazlası silinir)
  const doneSnap = await userRef(uid).collection("asyncDone").orderBy("at", "desc").limit(ASYNC_DONE_MAX + 10).get();
  const extra = doneSnap.docs.slice(ASYNC_DONE_MAX);
  if (extra.length) { const b = db.batch(); extra.forEach((d) => b.delete(d.ref)); await b.commit().catch(() => {}); }
  const done = doneSnap.docs.slice(0, ASYNC_DONE_MAX).map((d) => {
    const x = d.data();
    return { id: d.id, type: x.type as string, opponent: (x.opponent as string) ?? null, oppUid: (x.oppUid as string) ?? null, result: x.result as AsyncResult, reason: (x.reason as string) ?? null, payout: Number(x.payout ?? 0), at: Number(x.at ?? 0) };
  });
  return { list, done, max: ASYNC_MAX };
});

/** Arkadaşlarla oynamak için özel masa kurar; giriş ücretini alır, davet kodu döndürür. */
export const createPrivateTable = onCall(async (req) => {
  const uid = uidOf(req);
  await assertNotBanned(uid);
  const cfg = privateConfig(req.data?.type);
  const lang = langOf(req.data?.lang);
  const name = cleanName(req.data?.name, uid, lang);
  // Bekleyen oyun: yalnızca iki kişilik arkadaş masaları
  const asyncMode = req.data?.async === true && (cfg.players ?? 4) === 2;
  // Kod çakışmasını önlemek için birkaç deneme
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = newCode();
    const taken = await db.collection("tables").where("code", "==", code).where("status", "==", "waiting").limit(1).get();
    if (!taken.empty) continue;
    return db.runTransaction(async (t) => {
      if (asyncMode) await assertAsyncRoom(t, uid);
      const active = asyncMode ? null : await activeTableOf(t, uid);
      if (active) return { tableId: active, resumed: true, code: null };
      const w = (await t.get(walletRef(uid))).data() as WalletDoc | undefined;
      if (!w) return fail("noWallet");
      const me = (await t.get(userRef(uid))).data() ?? {};
      requireRate(cfg, me); // alt sınır (masanın şartı) ve üst sınır (seviye)
      if (w.balance < cfg.entry) fail("notEnoughChips", { need: cfg.entry, have: w.balance });
      applyTx(t, uid, w, -cfg.entry, "masa-giris", cfg.id);
      const id = db.collection("tables").doc().id;
      const now = Date.now();
      const table: TableDoc = {
        type: cfg.id, private: true, code, lang, status: "waiting",
        seats: [{ uid, name, bot: false, rate: rateOfUser(me), chipsWon: Number(me.chipsWon ?? 0) }], uids: [uid],
        createdAt: now, startAt: now + (asyncMode ? ASYNC_INVITE_MS : 24 * 3600_000), deadline: null, version: 0, view: null,
        ...(asyncMode ? { async: true, turnUid: null } : {}),
      };
      t.set(tableRef(id), table);
      if (!asyncMode) t.set(userRef(uid), { activeTable: id }, { merge: true });
      return { tableId: id, resumed: false, code };
    });
  }
  return fail("network");
});

/** Davet koduyla özel masaya oturur. */
export const joinPrivateTable = onCall(async (req) => {
  const uid = uidOf(req);
  await assertNotBanned(uid);
  const code = String(req.data?.code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  const rawName = req.data?.name;
  if (code.length !== 6) fail("codeNotFound", {}, "not-found");
  return db.runTransaction(async (t) => {
    const found = await t.get(
      db.collection("tables").where("code", "==", code).where("status", "==", "waiting").limit(1),
    );
    const snap = found.docs[0];
    const isAsync = (snap?.data() as TableDoc | undefined)?.async === true;
    // Bekleyen oyuna katılmak oturduğu canlı masayı etkilemez
    const active = isAsync ? null : await activeTableOf(t, uid);
    if (active) return { tableId: active, resumed: true };
    if (!snap) return fail("codeNotFound", {}, "not-found");
    const table = snap.data() as TableDoc;
    if (isAsync) {
      if (table.uids.includes(uid)) return { tableId: snap.id, resumed: true };
      await assertAsyncRoom(t, uid);
    }
    const cfg = configFor(table.type);
    if (table.seats.length >= (cfg.players ?? 4)) fail("tableFull");
    const w = (await t.get(walletRef(uid))).data() as WalletDoc | undefined;
    if (!w) return fail("noWallet");
    const me = (await t.get(userRef(uid))).data() ?? {};
    requireRate(cfg, me); // alt sınır (masanın şartı) ve üst sınır (seviye)
    if (w.balance < cfg.entry) fail("notEnoughChips", { need: cfg.entry, have: w.balance });
    applyTx(t, uid, w, -cfg.entry, "masa-giris", cfg.id);
    const name = cleanName(rawName, uid, table.lang);
    t.delete(userRef(uid).collection("invites").doc(snap.id));
    const next: TableDoc = {
      ...table,
      seats: [...table.seats, { uid, name, bot: false, rate: rateOfUser(me), chipsWon: Number(me.chipsWon ?? 0) }],
      uids: [...table.uids, uid],
      version: table.version + 1,
    };
    // İki kişilik özel oda dolunca oyun kendiliğinden başlar (kurucunun "Şimdi başlat"a basması gerekmez)
    if (next.seats.length >= (cfg.players ?? 4) && (cfg.players ?? 4) === 2) {
      // Bekleyen oyunda ilk hamleyi daveti kabul eden (son oturan) yapar
      const started = startGame(next, Date.now() % 1_000_000, next.async ? next.seats.length - 1 : undefined);
      await persist(t, snap.id, started.table, started.state, new Map());
    } else {
      t.set(tableRef(snap.id), next);
    }
    if (!isAsync) t.set(userRef(uid), { activeTable: snap.id }, { merge: true });
    return { tableId: snap.id, resumed: false };
  });
});

/** Masaya otur: giriş ücretini alır; uygun bekleyen masa yoksa yenisini açar. */
export const joinTable = onCall(async (req) => {
  const uid = uidOf(req);
  await assertNotBanned(uid);
  const cfg = joinableConfig(req.data?.type);
  const lang = langOf(req.data?.lang);
  const name = cleanName(req.data?.name, uid, lang);

  return db.runTransaction(async (t) => {
    const user = (await t.get(userRef(uid))).data() ?? {};
    if (user.activeTable) {
      const active = await t.get(tableRef(user.activeTable));
      const st = active.data()?.status;
      if (st === "waiting" || st === "playing") return { tableId: user.activeTable, resumed: true };
    }
    const w = (await t.get(walletRef(uid))).data() as WalletDoc | undefined;
    if (!w) return fail("noWallet");
    requireRate(cfg, user);
    if (w.balance < cfg.entry) fail("notEnoughChips", { need: cfg.entry, have: w.balance });

    const now = Date.now();
    const open = await t.get(db.collection("tables")
      .where("status", "==", "waiting")
      .where("private", "==", false)
      .where("type", "==", cfg.id)
      .where("lang", "==", lang)
      .where("startAt", ">", now + 500).limit(5));
    // Engel: birbirini engellemiş oyuncular aynı masaya oturtulmaz
    const free = async (d: FirebaseFirestore.QueryDocumentSnapshot) => {
      const tb = d.data() as TableDoc;
      return tb.seats.length < (cfg.players ?? 4) && !tb.uids.includes(uid) && !(await blockedWithAny(uid, tb.uids));
    };
    let candidate: FirebaseFirestore.QueryDocumentSnapshot | undefined;
    for (const d of open.docs) if (await free(d)) { candidate = d; break; }

    applyTx(t, uid, w, -cfg.entry, "masa-giris", cfg.id);
    let id: string;
    if (candidate) {
      id = candidate.id;
      const table = candidate.data() as TableDoc;
      const seats = [...table.seats, { uid, name, bot: false, rate: rateOfUser(user), chipsWon: Number(user.chipsWon ?? 0) }];
      const next: TableDoc = { ...table, seats, uids: [...table.uids, uid], version: table.version + 1 };
      if (seats.length === (cfg.players ?? 4)) {
        const started = startGame(next, now % 1_000_000);
        await persist(t, id, started.table, started.state, new Map());
      } else {
        t.set(tableRef(id), next);
      }
    } else {
      id = db.collection("tables").doc().id;
      const table: TableDoc = {
        type: cfg.id, private: false, code: null, lang, status: "waiting",
        seats: [{ uid, name, bot: false, rate: rateOfUser(user), chipsWon: Number(user.chipsWon ?? 0) }], uids: [uid],
        createdAt: now, startAt: now + (cfg.players === 2 ? TWO_WAIT_MS : WAIT_MS), deadline: null, version: 0, view: null,
      };
      t.set(tableRef(id), table);
    }
    t.set(userRef(uid), { activeTable: id }, { merge: true });
    return { tableId: id, resumed: false };
  });
});

/** Bekleme süresi dolan masayı botlarla başlatır (masadaki herhangi bir oyuncu çağırabilir). */
export const startTable = onCall(async (req) => {
  const uid = uidOf(req);
  const id = String(req.data?.tableId ?? "");
  return db.runTransaction(async (t) => {
    const { table } = await load(t, id);
    if (!table.uids.includes(uid)) fail("notAtTable", {}, "permission-denied");
    if (table.status !== "waiting") return { ok: true };
    if (table.private) {
      // Özel masayı yalnızca kuran kişi başlatır
      if (table.seats[0]?.uid !== uid) fail("hostOnly", {}, "permission-denied");
    }
    // Herkese açık masada (Çayhane ve iki kişilik rastgele arama) masadaki oyuncu beklemeden başlatabilir;
    // boş koltuklara bilgisayar oyuncuları oturur
    const started = startGame(table, Date.now() % 1_000_000);
    await persist(t, id, started.table, started.state, new Map());
    return { ok: true };
  });
});


/** Oyuncu hamlesi: sunucu doğrular, uygular, botları oynatır. */
export const act = onCall(async (req) => {
  const uid = uidOf(req);
  const id = String(req.data?.tableId ?? "");
  const action = req.data?.action as unknown;
  // Bekleyen oyunda sıra karşı tarafa geçerse ona, oyun biterse oyunculara telefon bildirimi (işlemden sonra)
  let before = { turnUid: null as string | null | undefined, status: "" }, wasAsync = false;
  const res = await db.runTransaction(async (t) => {
    const { table, state } = await load(t, id);
    before = { turnUid: table.turnUid, status: table.status }; wasAsync = table.async === true;
    if (table.status !== "playing" || !state) fail("notNow");
    const seat = table.seats.findIndex((s) => s.uid === uid);
    if (seat < 0) fail("notAtTable", {}, "permission-denied");
    const cfg = configFor(table.type);
    const G = gameFor(cfg);
    if (G.current(state) !== seat) fail("notYourTurn");
    const done = G.act(state, action);
    let next = done.next;
    // Oyuncu sırasını kendi eliyle tamamladı (taş attı): sohbetli odada iade oranına sayılır
    if (done.manual) table.seats = table.seats.map((x, i) => (i === seat ? { ...x, manual: (x.manual ?? 0) + 1, autoStreak: 0 } : x));
    next = runBots(next, cfg);
    const wallets = G.over(next) ? await walletsOf(t, table.uids) : new Map();
    await persist(t, id, table, next, wallets);
    return { ok: true };
  });
  if (wasAsync) await pushAfterAsync(id, before, uid);
  return res;
});

/**
 * Süre dolduysa otomatik hamle yapar ya da el arası bittiyse sonraki eli
 * dağıtır. Masadaki herhangi bir oyuncu çağırabilir; sunucu süreyi kontrol eder.
 */
export const claimTimeout = onCall(async (req) => {
  const uid = uidOf(req);
  const id = String(req.data?.tableId ?? "");
  // Bekleyen oyunda sıra karşı tarafa geçerse ona, oyun biterse oyunculara telefon bildirimi (işlemden sonra)
  let before = { turnUid: null as string | null | undefined, status: "" }, wasAsync = false;
  const res = await db.runTransaction(async (t) => {
    const { table, state } = await load(t, id);
    before = { turnUid: table.turnUid, status: table.status }; wasAsync = table.async === true;
    if (!table.uids.includes(uid)) fail("notAtTable", {}, "permission-denied");
    if (table.status !== "playing" || !state) return { ok: false };
    const cfg = configFor(table.type);
    const G = gameFor(cfg);
    const now = Date.now();
    if (!table.deadline) return { ok: false };
    if (now + 250 < table.deadline + GRACE_MS) return { ok: false };
    // Bekleyen oyun: 36 saatte hamle yapılmazsa oyun biter; hamle yapmayan kaybeder, rakibi ödülü alır
    const seatNo = G.awaiting(state) ? G.current(state) : -1;
    const late = seatNo >= 0 ? table.seats[seatNo] : undefined;
    const rival = table.seats.findIndex((x, i) => i !== seatNo && !!x.uid && !x.bot);
    if (table.async && late?.uid && !late.bot && rival >= 0) {
      const seats = table.seats.map((x, i) => (i === seatNo ? { ...x, timedOut: true } : x));
      const wallets = await walletsOf(t, table.uids);
      await persist(t, id, { ...table, seats }, G.winFor(state, rival), wallets);
      return { ok: true, forfeit: true };
    }
    // Rakip daha önce masadan kalkmışsa (yerinde bilgisayar): süresi dolan da kaybeder, masa kapanır
    if (table.async && late?.uid && !late.bot) {
      const uids = table.uids.filter((u) => u !== late.uid);
      const others = await walletsOf(t, uids);
      const seats = table.seats.map((x, i) => (i === seatNo ? { uid: null, name: x.name, bot: true, was: late.uid! } : x));
      if (G.rated) t.set(userRef(late.uid), playedInc(configFor(table.type)), { merge: true });
      recordAsyncDone(t, late.uid, id, table, seatNo, "lost", "timeout");
      if (!uids.length) {
        t.set(tableRef(id), { ...table, seats, uids, status: "abandoned", deadline: null, turnUid: null, version: table.version + 1 });
        return { ok: true, forfeit: true };
      }
      G.setBot(state, seatNo);
      const after = runBots(state, cfg);
      await persist(t, id, { ...table, seats, uids }, after, others);
      return { ok: true, forfeit: true };
    }
    const done = G.timeout(state);
    if (!done) return { ok: false };
    if (done.auto) countAuto(table, state);
    let next = done.next;
    next = runBots(next, cfg);
    const wallets = G.over(next) ? await walletsOf(t, table.uids) : new Map();
    await persist(t, id, table, next, wallets);
    return { ok: true };
  });
  if (wasAsync) await pushAfterAsync(id, before, null);
  return res;
});

/**
 * Yalnızca emülatör testleri: oyunu, kalan bütün hamleler süre dolumuyla otomatik
 * oynanmış gibi sonuna kadar götürür (deste biter, kimse bitiremez).
 */
export const testRunTimeouts = onCall(async (req) => {
  const uid = uidOf(req);
  if (!IS_EMULATOR) fail("storeSoon");
  const id = String(req.data?.tableId ?? "");
  return db.runTransaction(async (t) => {
    const { table, state } = await load(t, id);
    if (!table.uids.includes(uid)) fail("notAtTable", {}, "permission-denied");
    if (table.status !== "playing" || !state) return { ok: false };
    const G = gameFor(configFor(table.type));
    let next = state;
    // İsteğe bağlı: önce masadaki insanların "manual" sayıda sırası elle oynanmış sayılır
    const manualTurns = Math.max(0, Math.floor(Number(req.data?.manualFor?.turns ?? 0)));
    const manualUid = String(req.data?.manualFor?.uid ?? "");
    // İsteğe bağlı: yalnızca bu kadar sıra oynatılır (uyarı testi için oyunu bitirmeden)
    const limit = req.data?.winnerUid ? 0 : Math.max(0, Math.floor(Number(req.data?.turns ?? 0))) || Infinity;
    for (let guard = 0, n = 0; !G.over(next) && guard < 2000 && n < limit; guard++, n++) {
      if (!G.awaiting(next)) { const d = G.timeout(next); if (!d) break; next = d.next; continue; }
      const seat = table.seats[G.current(next)];
      const counted = table.seats.find((x) => x.uid === manualUid);
      if (seat?.uid === manualUid && (counted?.manual ?? 0) < manualTurns) {
        table.seats = table.seats.map((x) => (x.uid === manualUid ? { ...x, manual: (x.manual ?? 0) + 1, autoStreak: 0 } : x));
      } else countAuto(table, next);
      const d = G.timeout(next);
      if (!d) break;
      next = d.next;
    }
    // İsteğe bağlı: oyunu bu oyuncu ıstakasını bitirmiş gibi kazanır (ödeme ve kayıt testleri)
    const winSeat = table.seats.findIndex((x) => x.uid === String(req.data?.winnerUid ?? "-"));
    if (winSeat >= 0 && !G.over(next)) next = G.winFor(next, winSeat);
    const wallets = await walletsOf(t, table.uids);
    await persist(t, id, table, next, wallets);
    return { ok: true, reason: next.lastResult?.reason ?? (G.over(next) && G.noWinner(next) ? "deckEmpty" : null) };
  });
});

/** El sonucu ekranında "Sonraki El": masadaki herkes hazırsa beklemeden dağıtır. */
export const nextHand = onCall(async (req) => {
  const uid = uidOf(req);
  const id = String(req.data?.tableId ?? "");
  return db.runTransaction(async (t) => {
    const { table, state } = await load(t, id);
    if (!table.uids.includes(uid)) fail("notAtTable", {}, "permission-denied");
    if (table.status !== "playing" || !state) return { ok: false };
    // Tek gerçek oyunculu masada beklemeye gerek yok; çok oyunculuda süre dolunca dağıtılır.
    if (table.uids.length > 1) return { ok: false };
    const cfg = configFor(table.type);
    const dealt = gameFor(cfg).nextHand?.(state);
    if (!dealt) return { ok: false };
    const next = runBots(dealt, cfg);
    await persist(t, id, table, next, new Map());
    return { ok: true };
  });
});

/** Masadan kalk: yeri bota devredilir, giriş ücreti iade edilmez. */
export const leaveTable = onCall(async (req) => {
  const uid = uidOf(req);
  const id = String(req.data?.tableId ?? "");
  return db.runTransaction(async (t) => {
    // İşlemde önce tüm okumalar, sonra yazmalar.
    const { table, state } = await load(t, id);
    const seat = table.seats.findIndex((s) => s.uid === uid);
    const uids = table.uids.filter((u) => u !== uid);
    const w = (await t.get(walletRef(uid))).data() as WalletDoc | undefined;
    const others = table.status === "playing" ? await walletsOf(t, uids) : new Map<string, WalletDoc>();
    if (!table.async) t.set(userRef(uid), { activeTable: null }, { merge: true });
    if (seat < 0) return { ok: true };
    const seats = table.seats.map((s, i) => (i === seat ? { uid: null, name: s.name, bot: true, ...(table.async ? { was: uid, left: true } : {}) } : s));
    if (table.async && table.status === "playing" && state && !gameFor(configFor(table.type)).over(state)) recordAsyncDone(t, uid, id, table, seat, "lost", "left");
    // Oyun sürerken masadan kalkan oyuncu yenilmiş sayılır (başarı oranına işlenir)
    if (table.status === "playing" && state && gameFor(configFor(table.type)).rated && !gameFor(configFor(table.type)).over(state)) t.set(userRef(uid), playedInc(configFor(table.type)), { merge: true });
    if (table.status === "waiting") {
      // Başlamamış masadan kalkan oyuncuya giriş ücreti iade edilir.
      // Misafir ücret ödemediği için iade yok
      if (w) applyTx(t, uid, w, configFor(table.type).entry, "iade", table.type);
      const rest = table.seats.filter((_, i) => i !== seat);
      t.set(tableRef(id), { ...table, seats: rest, uids, status: rest.length ? "waiting" : "abandoned", version: table.version + 1 });
      return { ok: true };
    }
    if (!state || table.status !== "playing") return { ok: true };
    if (!uids.length) {
      t.set(tableRef(id), { ...table, seats, uids, status: "abandoned", deadline: null, version: table.version + 1 });
      return { ok: true };
    }
    const cfg = configFor(table.type);
    gameFor(cfg).setBot(state, seat);
    const next = runBots(state, cfg);
    await persist(t, id, { ...table, seats, uids }, next, others);
    return { ok: true };
  });
});


export type { PublicView };
