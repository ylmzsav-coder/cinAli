/**
 * Arkadaşlar, çevrimiçi durumu ve masa izleme.
 *
 * Firestore:
 *  users/{uid}                  { name, activeTable, lastSeen }
 *  users/{uid}/friends/{fid}    { name, since }       (iki tarafa da sunucu yazar)
 *  users/{uid}/requests/{from}  { name, at }          (bekleyen arkadaşlık isteği)
 *  users/{uid}/notices/follow_{from} { kind, from, name, at }  ("… seni takip etmeye başladı" bildirimi)
 */
import { assertNotBanned } from "./admin";
import { blockedEither } from "./blocks";
import { FieldValue } from "firebase-admin/firestore";
import { onCall } from "firebase-functions/v2/https";
import { db, fail, uidOf } from "./common";
import { cleanName } from "./profanity";
import { pushInvite, pushNotice } from "./push";
import { ONLINE_SHOW_AT } from "../../src/economy/config";
import { ratePercent, sameTier } from "../../src/economy/tables";

/** Kullanıcı belgesindeki oyun sayılarından başarı oranı (yüzde). */
const rateOf = (u: Record<string, unknown> | undefined) => ratePercent(Number(u?.gamesWon ?? 0), Number(u?.gamesPlayed ?? 0));

/** Son görülme bundan yeniyse çevrimiçi sayılır (istemci dakikada bir bildirir). */
export const ONLINE_MS = 2.5 * 60_000;
/** Bir masayı aynı anda izleyebilecek en fazla kişi. */

const userRef = (uid: string) => db.collection("users").doc(uid);
const friendRef = (uid: string, fid: string) => userRef(uid).collection("friends").doc(fid);
const requestRef = (uid: string, from: string) => userRef(uid).collection("requests").doc(from);
/** Takip bildirimi: takip edene göre tek kayıt (bırakıp yeniden takip edince yenilenir, çoğalmaz). */
export const followNoticeRef = (uid: string, from: string) => userRef(uid).collection("notices").doc(`follow_${from}`);
/** Bildirim listesinde en çok bu kadar kayıt gösterilir. */
export const NOTICES_MAX = 20;
const tableRef = (id: string) => db.collection("tables").doc(id);

const str = (v: unknown, max = 128) => (typeof v === "string" ? v.slice(0, max) : "");

/** Uygulama açıkken dakikada bir: çevrimiçi durumu ve görünen ad. */
export const heartbeat = onCall(async (req) => {
  const uid = uidOf(req);
  const patch: Record<string, unknown> = { lastSeen: Date.now() };
  const raw = str(req.data?.name, 40);
  if (raw.trim()) patch.name = cleanName(raw, uid, "en");
  // Profil ayarı: arkadaşlardan oyun daveti alınsın mı
  if (typeof req.data?.invites === "boolean") patch.allowInvites = req.data.invites;
  // Yaş beyanı: 18 yaşından küçükler sohbetli masalarda yazışamaz
  if (typeof req.data?.adult === "boolean") patch.adult = req.data.adult;
  await userRef(uid).set(patch, { merge: true });
  return { ok: true };
});

/**
 * Ana menüdeki "Çevrimiçi" sayısı: son görülmesi ONLINE_MS içinde olan kullanıcılar (gerçek sayı).
 * Sayı ilk kez ONLINE_SHOW_AT'e ulaşınca meta/online.shown kalıcı olarak açılır; düğme o andan
 * sonra herkese hep görünür. Maliyet için sonuç 30 saniye bellekte tutulur.
 */
let onlineCache: { at: number; n: number; shown: boolean } | null = null;
export const onlineCount = onCall(async (req) => {
  uidOf(req);
  const now = Date.now();
  if (onlineCache && now - onlineCache.at < 30_000) return { count: onlineCache.n, shown: onlineCache.shown };
  const metaRef = db.collection("meta").doc("online");
  const [snap, meta] = await Promise.all([
    db.collection("users").where("lastSeen", ">", now - ONLINE_MS).count().get(),
    metaRef.get(),
  ]);
  const n = snap.data().count;
  let shown = meta.data()?.shown === true;
  if (!shown && n >= ONLINE_SHOW_AT) {
    shown = true;
    await metaRef.set({ shown: true, shownAt: now, count: n }, { merge: true });
  }
  onlineCache = { at: now, n, shown };
  return { count: n, shown };
});

/**
 * Arkadaş ekle / takip et (tek taraflı): oyuncu istediği kişiyi kendi listesine kaydeder.
 * Eklenen kişiye "… seni takip etmeye başladı" bildirimi gider; onun listesi değişmez.
 * (İşlev adı eski sürümlerle uyum için aynı kaldı.)
 */
export const sendFriendRequest = onCall(async (req) => {
  const uid = uidOf(req);
  await assertNotBanned(uid);
  const target = str(req.data?.targetUid);
  if (!target || target === uid) fail("badRequest", {}, "invalid-argument");
  // Takip edilene telefon bildirimi (işlemden sonra; zaten takip ediliyorsa gitmez)
  let notice: { kind: "follow"; from: string; name: string } | null = null;
  const res = await db.runTransaction(async (t) => {
    notice = null;
    const [them, already, me] = await Promise.all([t.get(userRef(target)), t.get(friendRef(uid, target)), t.get(userRef(uid))]);
    if (!them.exists) return fail("userNotFound", {}, "not-found");
    if (await blockedEither(uid, target, t)) fail("blocked", {}, "permission-denied");
    if (already.exists) return { status: "friends" };
    const now = Date.now();
    t.set(friendRef(uid, target), { name: (them.data()?.name as string) || "?", fid: target, since: now });
    t.set(followNoticeRef(target, uid), { kind: "follow", from: uid, name: (me.data()?.name as string) || "?", at: now });
    notice = { kind: "follow", from: uid, name: (me.data()?.name as string) || "?" };
    // Eski sürümden kalan bekleyen istekler temizlenir
    t.delete(requestRef(uid, target));
    t.delete(requestRef(target, uid));
    return { status: "friends" };
  });
  if (notice) await pushNotice(target, notice);
  return res;
});

/**
 * Takip bildirimindeki "Teşekkür et": takip eden oyuncuya "… takip için teşekkür etti" bildirimi gider.
 * Yalnızca seni gerçekten takip eden oyuncuya gönderilebilir (başkasına bildirim atılamaz); her takipçiye tek bildirim.
 */
export const thankFollow = onCall(async (req) => {
  const uid = uidOf(req);
  await assertNotBanned(uid);
  const target = str(req.data?.targetUid);
  if (!target || target === uid) fail("badRequest", {}, "invalid-argument");
  let name = "";
  const res = await db.runTransaction(async (t) => {
    const [follows, me] = await Promise.all([t.get(friendRef(target, uid)), t.get(userRef(uid))]);
    if (!follows.exists) return { ok: false };
    if (await blockedEither(uid, target, t)) fail("blocked", {}, "permission-denied");
    name = (me.data()?.name as string) || "?";
    t.set(userRef(target).collection("notices").doc(`thanks_${uid}`), { kind: "thanks", from: uid, name, at: Date.now() });
    return { ok: true };
  });
  if (res.ok) await pushNotice(target, { kind: "thanks", from: uid, name });
  return res;
});

/** Gelen isteği kabul ya da reddet. */
export const respondFriendRequest = onCall(async (req) => {
  const uid = uidOf(req);
  const from = str(req.data?.fromUid);
  const accept = req.data?.accept === true;
  if (!from) fail("badRequest", {}, "invalid-argument");
  return db.runTransaction(async (t) => {
    const [r, me] = await Promise.all([t.get(requestRef(uid, from)), t.get(userRef(uid))]);
    if (!r.exists) return { status: "none" };
    t.delete(r.ref);
    if (!accept) return { status: "declined" };
    const now = Date.now();
    t.set(friendRef(uid, from), { name: r.data()!.name ?? "?", fid: from, since: now });
    t.set(friendRef(from, uid), { name: (me.data()?.name as string) || "?", fid: uid, since: now });
    return { status: "friends" };
  });
});

/** Arkadaş listesinden çıkar (yalnızca kendi listenden; karşı tarafa haber gitmez). */
export const removeFriend = onCall(async (req) => {
  const uid = uidOf(req);
  const fid = str(req.data?.friendUid);
  if (!fid) fail("badRequest", {}, "invalid-argument");
  // Takip bırakılınca henüz görülmemiş "takip etmeye başladı" bildirimi de kalkar
  await Promise.all([friendRef(uid, fid).delete(), followNoticeRef(fid, uid).delete()]);
  return { ok: true };
});

/** Görülen bildirimleri sil (yalnızca kendi bildirimleri). */
export const clearNotices = onCall(async (req) => {
  const uid = uidOf(req);
  const ids = Array.isArray(req.data?.ids) ? (req.data.ids as unknown[]).slice(0, 50).map((x) => str(x)).filter(Boolean) : [];
  if (!ids.length) return { ok: true };
  const batch = db.batch();
  for (const id of ids) batch.delete(userRef(uid).collection("notices").doc(id));
  await batch.commit();
  return { ok: true };
});

export interface FriendStatus {
  uid: string;
  name: string;
  online: boolean;
  tableStatus: "waiting" | "playing" | null;
  /** Başarı oranı: oyun isteği yalnızca aynı seviyedeki arkadaşa gönderilir. */
  rate: number;
}

/**
 * Arkadaş listesi ve durumları. Başkasının kullanıcı belgesi istemciye kapalı
 * olduğu için durumlar sunucuda toplanır.
 */
export const friendsStatus = onCall(async (req) => {
  const uid = uidOf(req);
  const [friends, requests, invites, meSnap, notices, turns] = await Promise.all([
    userRef(uid).collection("friends").limit(200).get(),
    userRef(uid).collection("requests").orderBy("at", "desc").limit(50).get(),
    userRef(uid).collection("invites").orderBy("at", "desc").limit(10).get(),
    userRef(uid).get(),
    userRef(uid).collection("notices").orderBy("at", "desc").limit(NOTICES_MAX).get(),
    // Bekleyen oyunlarda sırası gelen masalar
    db.collection("tables").where("turnUid", "==", uid).limit(20).get(),
  ]);
  const now = Date.now();
  // Bildirimi gönderenlerin güncel adı, fotoğrafı ve seviyesi (bildirime dokununca sayfası açılır)
  const noticeUsers = notices.empty ? [] : await db.getAll(...notices.docs.map((n) => userRef(String(n.data().from || "x"))));
  const invTables = invites.empty ? [] : await db.getAll(...invites.docs.map((d) => tableRef(d.id)));
  const inviteTables = new Map(invTables.map((s) => [s.id, s.data()?.status as string | undefined]));
  const users = friends.empty ? [] : await db.getAll(...friends.docs.map((d) => userRef(d.id)));
  const tableIds = [...new Set(users.map((u) => u.data()?.activeTable as string | undefined).filter((x): x is string => !!x))];
  const tables = tableIds.length ? await db.getAll(...tableIds.map(tableRef)) : [];
  const tableById = new Map(tables.map((s) => [s.id, s.data()]));
  const list: FriendStatus[] = friends.docs.map((d, i) => {
    const u = users[i]?.data() ?? {};
    const tid = (u.activeTable as string | undefined) ?? null;
    const tb = tid ? tableById.get(tid) : undefined;
    const st = tb?.status === "waiting" || tb?.status === "playing" ? (tb.status as "waiting" | "playing") : null;
    return {
      uid: d.id,
      name: (u.name as string) || (d.data().name as string) || "?",
      online: typeof u.lastSeen === "number" && now - u.lastSeen < ONLINE_MS,
      tableStatus: st,
      rate: rateOf(u),
    };
  });
  // Çevrimiçi olanlar ve masada oynayanlar önce
  list.sort((a, b) => Number(!!b.tableStatus) - Number(!!a.tableStatus) || Number(b.online) - Number(a.online) || a.name.localeCompare(b.name));
  return {
    myRate: rateOf(meSnap.data()),
    friends: list,
    requests: requests.docs.map((r) => ({ uid: r.id, name: (r.data().name as string) || "?" })),
    // "… seni takip etmeye başladı" bildirimleri (görülünce clearNotices ile silinir)
    notices: notices.docs.map((n, i) => {
      const u = noticeUsers[i]?.data();
      const played = Number(u?.gamesPlayed ?? 0), won = Number(u?.gamesWon ?? 0);
      return { id: n.id, kind: n.data().kind as string, uid: n.data().from as string, name: (u?.name as string) || (n.data().name as string) || "?", photo: (u?.photo as string | undefined) ?? null, rate: ratePercent(won, played), played, won, at: Number(n.data().at ?? 0) };
    }),
    // Geçerli masa davetleri: davet eden masa hâlâ açık (bekliyor) ve süre dolmadı.
    // Oyundaki arkadaşın daveti bekler; oyunu bitip menüye dönünce görür.
    invites: invites.docs
      .filter((d) => now - (d.data().at as number) < (d.data().async ? ASYNC_INVITE_MS : INVITE_MS) && inviteTables.get(d.id) === "waiting")
      .map((d) => ({ tableId: d.id, name: d.data().name as string, code: d.data().code as string, type: d.data().type as string, fromUid: d.data().fromUid as string, accepted: d.data().accepted === true, async: d.data().async === true })),
    asyncTurns: turns.docs.filter((d) => d.data().async === true && d.data().status === "playing").length,
  };
});


/** Bekleyen oyun daveti: 3 gün (masalar.ts ASYNC_INVITE_MS ile aynı). */
const ASYNC_INVITE_MS = 3 * 24 * 3600_000;
/** Masa daveti en fazla bu kadar geçerli (masa kapanınca daha önce düşer). */
export const INVITE_MS = 60 * 60_000;
const inviteRef = (uid: string, tableId: string) => userRef(uid).collection("invites").doc(tableId);

/**
 * Özel masadan arkadaşa doğrudan davet. Davet, arkadaşın profilinde ve ana menüsünde görünür.
 */
export const inviteFriend = onCall(async (req) => {
  const uid = uidOf(req);
  const id = str(req.data?.tableId);
  const fid = str(req.data?.friendUid);
  if (!id || !fid) fail("badRequest", {}, "invalid-argument");
  // Davet edilene telefon bildirimi (işlemden sonra)
  let inv = { name: "", type: "", async: false };
  const res = await db.runTransaction(async (t) => {
    const [tSnap, fSnap, me] = await Promise.all([t.get(tableRef(id)), t.get(friendRef(uid, fid)), t.get(userRef(uid))]);
    const table = tSnap.data();
    if (!table || !(table.uids as string[]).includes(uid)) return fail("notAtTable", {}, "permission-denied");
    if (!table.private || table.status !== "waiting" || !table.code) fail("notNow");
    if (!fSnap.exists) fail("notFriend", {}, "permission-denied");
    const target = await t.get(userRef(fid));
    if (target.data()?.allowInvites === false) fail("invitesOff");
    if (await blockedEither(uid, fid, t)) fail("blocked", {}, "permission-denied");
    // Oyun daveti yalnızca aynı seviyedeki (başarı oranı kategorisi) arkadaşa
    if (!sameTier(rateOf(me.data()), rateOf(target.data()))) fail("tierMismatch", {}, "permission-denied");
    t.set(inviteRef(fid, id), {
      fromUid: uid,
      name: (me.data()?.name as string) || "?",
      code: table.code,
      type: table.type,
      at: Date.now(),
      // Bekleyen oyun daveti 3 gün geçerli
      ...(table.async === true ? { async: true } : {}),
    });
    // Davet eden, bekleme ekranında davetin durumunu görür (gönderildi / reddetti)
    t.update(tableRef(id), { [`invited.${fid}`]: (target.data()?.name as string) || "?", [`declined.${fid}`]: FieldValue.delete(), [`accepted.${fid}`]: FieldValue.delete() });
    inv = { name: (me.data()?.name as string) || "?", type: String(table.type), async: table.async === true };
    return { ok: true };
  });
  await pushInvite(fid, id, inv);
  return res;
});

/**
 * Oyundaki oyuncu daveti kabul eder: "oyunum bitince gelirim". Davet eden bekleme odasında
 * "kabul etti" görür; oyuncu oyunu bitince masaya geçer (masa hâlâ bekliyorsa).
 */
export const acceptInvite = onCall(async (req) => {
  const uid = uidOf(req);
  const id = str(req.data?.tableId);
  if (!id) fail("badRequest", {}, "invalid-argument");
  const [inv, tb, me] = await Promise.all([inviteRef(uid, id).get(), tableRef(id).get(), userRef(uid).get()]);
  if (!inv.exists || tb.data()?.status !== "waiting") return fail("inviteGone", {}, "not-found");
  await inviteRef(uid, id).update({ accepted: true });
  await tableRef(id).update({ [`accepted.${uid}`]: (me.data()?.name as string) || "?" }).catch(() => {});
  return { ok: true, code: inv.data()!.code as string };
});

/** Gelen masa davetini reddet. */
export const declineInvite = onCall(async (req) => {
  const uid = uidOf(req);
  const id = str(req.data?.tableId);
  if (!id) return { ok: true };
  await inviteRef(uid, id).delete();
  // Davet edene "reddetti" bilgisi (masa hâlâ bekliyorsa)
  const [tb, me] = await Promise.all([tableRef(id).get(), userRef(uid).get()]);
  if (tb.exists && tb.data()?.status === "waiting") {
    await tableRef(id).update({ [`declined.${uid}`]: (me.data()?.name as string) || "?", [`accepted.${uid}`]: FieldValue.delete() }).catch(() => {});
  }
  return { ok: true };
});

