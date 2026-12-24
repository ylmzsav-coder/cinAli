import { MicIcon } from "./MicIcon";
/**
 * Çek-at oyunu ekranı (Uzay, Çiftetelli): masa seçimi (giriş ücreti), oyun ekranı ve sonuç penceresi.
 * Sunucu açıkken (CLOUD) masa çevrimiçidir: gerçek oyuncularla eşleşilir, boş koltuklara bilgisayar oturur;
 * değilse cihazda bilgisayarlara karşı oynanır. Oyun bitmeden masadan çıkılırsa yenilgi sayılır.
 */
import { shortLeft } from "./timeLeft";
import { ExitIcon } from "./ExitIcon";
import { MatchChat } from "./MatchChat";
import type { ChatChannel } from "./Game";
import type { VoiceControl } from "../online/voice";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { BACK_EVENT } from "../backButton";
import { CState, CTile, drawTile, prevOf, takeDiscard } from "../match/engine";
import { dealStyle, useDealAnimation } from "./deal";
import type { ReactNode } from "react";
import { MATCH_TURN_SECONDS, matchStakes } from "../economy/config";
import { wallet } from "../economy/wallet";
import { myRate, recordMatch } from "../stats";
import { botNames, t, tk, type StringKey } from "../i18n";
import { tileSound } from "../feedback";
import type { Settings } from "../storage";
import { Avatar } from "./Profile";
import { Chips } from "./Chips";
import { KumbaraIcon } from "./Kumbara";
import { useWallet } from "../economy/useWallet";
import { formatChips, kumbaraBorder } from "../economy/tables";
import { WinKumbara, WIN_COUNT_FINISH } from "./WinKumbara";
import { RocketLaunch } from "./RocketLaunch";
import { LobbyRulesLink } from "./LobbyRules";
import { playLose, stopJingle } from "../jingles";
import { SitFriendChoices, TableLobby } from "./Lobby";
import { AUTO_NEXT_SECONDS } from "./Game";
import { momentShareError, shareMomentNow } from "./Feed";
import { captureElement } from "../feed";
import type { MatchAction } from "../match/rules";
import { matchTable, type TableConfig } from "../economy/tables";

const ME = 0;

interface Drag {
  kind: "deck" | "take" | "tile";
  id?: number;
  x: number; y: number; sx: number; sy: number; w: number; h: number;
  active: boolean;
  target: "rack" | "discard" | null;
  /** Istakada bırakılacak yuva */
  at: number | null;
}

/** Çek-at oyununun durumu (Uzay: gök cisimleri). */
type AnyState = CState<string>;
type AnyTile = CTile<string>;
interface Saved { state: AnyState; entry: number; prize: number; settled?: boolean; payout?: number }

/** Taş bileşeninin özellikleri. */
export interface TileProps {
  tile: AnyTile; selected?: boolean; onClick?: () => void; small?: boolean; paired?: boolean; extra?: string; onPointerDown?: (e: React.PointerEvent) => void;
}

/**
 * Çek-at oyunu tanımı: masa, ıstaka, sürükle-bırak, süre ve ödeme ortak; kurallar, taşlar ve metinler oyuna özgü.
 */
export interface Variant {
  /** Cüzdan kayıtlarındaki oyun adı ve kök CSS sınıfı */
  id: "uzay" | "cifte";
  /** Istaka sütun sayısı (iki sıra); yoksa 10 */
  cols?: number;
  /** Masadaki oyuncu sayısı (Çiftetelli: 2); verilmezse 4. */
  seats?: 2 | 4;
  saveKey: string;
  stakeKey: string;
  introKey: string;
  version: number;
  Icon: (p: { size?: string }) => ReactNode;
  keys: { title: StringKey; introTitle: StringKey; introText: StringKey; progress: StringKey; hintFirst: StringKey; forfeited: StringKey; win: StringKey; lost: StringKey };
  newGame: (names: string[], bots: boolean[], seed: number) => AnyState;
  botStep: (s: AnyState) => AnyState;
  autoStep: (s: AnyState) => AnyState;
  discard: (s: AnyState, id: number) => AnyState;
  /** Desteden çekme / soldakinin taşını alma (yoksa ortak kural: çek, sonra at) */
  draw?: (s: AnyState) => AnyState;
  take?: (s: AnyState) => AnyState;
  /** Rakibin attığı taş ıstakaya yarar mı (Çiftetelli: "Rakipten al" kutusu yeşil parlar) */
  helps?: (rack: AnyTile[], tile: AnyTile) => boolean;
  /** Tek taş uyarısı: bu taşı atmak ilerlemeyi geri götürür mü (dizili taş)? */
  risky?: (rack: AnyTile[], tile: AnyTile) => boolean;
  /** Istakanın ilerlemesi (Uzay: farklı sembol sayısı) ve hedef */
  progress: (rack: AnyTile[]) => number;
  target: number;
  sortRack: (rack: AnyTile[]) => AnyTile[];
  /** Sayılan (yeşil çerçeveli) taşlar */
  highlighted: (rack: AnyTile[]) => Set<number>;
  Tile: (p: TileProps) => ReactNode;
  /** Istakadaki sabit yerler (Uzay): her yuvada soluk "gölge" taş durur, taş kendi gölgesine oturur. */
  home?: Home;
}

/**
 * Çevrimiçi masa: durum sunucudan gelir (kendi koltuğumuz 0), hamleler sunucuya gider.
 * Ödeme, süre dolumu ve bilgisayar hamleleri sunucudadır.
 */
export interface MatchOnline {
  state: CState<string> | null;
  deadline: number | null;
  entry: number;
  prize: number;
  payout?: number;
  send: (a: MatchAction) => Promise<unknown>;
  timeout: () => Promise<unknown>;
  /** Oyun sürerken masadan kalk (yeri bota geçer, giriş iade edilmez). */
  leave: () => void;
  /** Oyun bitti: menüye dön. */
  done: () => void;
  /** Aynı masada yeni oyun (yoksa sayaç yok). */
  again?: () => void;
  /** Masadaki gerçek oyuncuların başarı oranı (koltuk sırası, 0 = biz). */
  seatRates?: (number | null)[];
  /** Sohbet (Çiftetelli): hazır mesaj, emoji ve serbest yazışma */
  chat?: ChatChannel;
  /** Sesli sohbet (Çiftetelli, 18+) */
  voice?: VoiceControl;
}

/** Gölgeli ıstaka: yuva başına gölge sembolü ve her sembolün yerleşeceği yuvalar (sırayla). */
/** Bilgisayar oyuncunun sırası gelince taş çekmeden önce düşünme süresi (ms). */
export const botThinkMs = () => { try { const v = localStorage.getItem("wordokey.botThinkMs"); if (v !== null) return Number(v); } catch { /* yok */ } return 3000; };

export interface Home { ghosts: (string | null)[]; slotsFor: (fig: string) => number[]; /** Boş yuvada dikey yazı (i18n anahtarı), ör. Çiftetelli'nin "TAŞ / KOY" sütunu */ marks?: Record<number, string>; /** Boş yuvada iki satır yatay yazı (i18n anahtarları), ör. Uzay'ın "TAŞ / KOY" yuvaları */ markLines?: Record<number, [string, string]> }

/** Taşın oturacağı yuva: kendi gölgesi boşsa orası, değilse gölgesiz ilk boş yuva, o da yoksa ilk boş yuva. */
export function homeIndex(layout: Slots, fig: string | null | undefined, home: Home): number {
  for (const i of fig ? home.slotsFor(fig) : []) if (layout[i] === null || layout[i] === undefined) return i;
  for (let i = 0; i < layout.length; i++) if (layout[i] === null && !home.ghosts[i]) return i;
  const j = layout.indexOf(null);
  return j >= 0 ? j : layout.length;
}

const loadSaved = (V: Variant): Saved | null => { const s = read<Saved>(V.saveKey); return s?.state?.v === V.version ? s : null; };

const read = <T,>(k: string): T | null => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : null; } catch { return null; } };
const write = (k: string, v: unknown) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* yok */ } };

/** Istaka yuvası sayısı: iki sıra × 8 (en çok 15 taş; boş yuvalar oyuncunun istediği gibi dizmesi için). */
export const RACK_SLOTS = 20; // 10 sütun × 2 sıra (en çok 15 taş; Diz ve At ıstakanın üstünde, destenin yanında)
type Slots = (number | null)[];

/**
 * Kayıtlı yuvalar + eldeki taşlar → güncel yuvalar (okey ıstakası gibi): ıstakadan çıkan taşın
 * yeri boş kalır, ıstakaya yeni gelen taş (yeri belirtilmemişse) ilk boş yuvaya oturur.
 */
export function layoutSlots(slots: Slots, rack: { id: number; fig?: string | null }[], home?: Home): Slots {
  const ids = new Set(rack.map((x) => x.id));
  const seen = new Set<number>();
  const out: Slots = Array.from({ length: Math.max(home?.ghosts.length ?? RACK_SLOTS, slots.length) }, (_, i) => {
    const v = slots[i] ?? null;
    if (v === null || !ids.has(v) || seen.has(v)) return null;
    seen.add(v);
    return v;
  });
  const figOf = new Map(rack.map((x) => [x.id, x.fig]));
  for (const x of rack) {
    if (seen.has(x.id)) continue;
    let j = home ? homeIndex(out, x.fig, home) : out.indexOf(null);
    // Kendi gölgesinde başka figür duruyorsa: yeni taş kendi yerine oturur, oradaki taş boş bir yuvaya kayar
    if (home && x.fig && !home.slotsFor(x.fig).includes(j)) {
      const k = home.slotsFor(x.fig).find((i) => out[i] !== null && figOf.get(out[i]!) !== x.fig);
      if (k !== undefined) {
        const o = out[k]!;
        out[k] = null;
        if (j >= 0 && j < out.length) out[j] = o; else out.push(o);
        j = k;
      }
    }
    if (j >= 0 && j < out.length) out[j] = x.id; else out.push(x.id);
    seen.add(x.id);
  }
  // Yerinde olmayan taş kendi gölgesine geçer: gölge boşsa oraya, başka figür duruyorsa yer değiştirirler
  if (home) for (let pass = 0; pass < 2; pass++) for (let i = 0; i < out.length; i++) {
    const id = out[i];
    const f = id !== null ? figOf.get(id) : null;
    if (!f || home.slotsFor(f).includes(i)) continue;
    const free = home.slotsFor(f).find((h) => out[h] === null || out[h] === undefined);
    const k = free ?? home.slotsFor(f).find((h) => figOf.get(out[h]!) !== f);
    if (k !== undefined) { out[i] = out[k] ?? null; out[k] = id; }
  }
  return out;
}

/** Taşı yuvaya koyar; yuva doluysa taşlar en yakın boş yuvaya doğru bir kayar (araya sokma). */
export function placeAt(slots: Slots, idx: number, id: number): Slots {
  const s = slots.slice();
  if (s[idx] === null || s[idx] === undefined) { s[idx] = id; return s; }
  let r = -1, l = -1;
  for (let j = idx + 1; j < s.length; j++) if (s[j] === null) { r = j; break; }
  for (let j = idx - 1; j >= 0; j--) if (s[j] === null) { l = j; break; }
  if (r >= 0 && (l < 0 || r - idx <= idx - l)) { for (let j = r; j > idx; j--) s[j] = s[j - 1]; s[idx] = id; return s; }
  if (l >= 0) { for (let j = l; j < idx; j++) s[j] = s[j + 1]; s[idx] = id; return s; }
  s.push(id);
  return s;
}

export function MatchGame({ variant: V, settings, onBack, onShop, online, onOnline }: { variant: Variant; settings: Settings; onBack: () => void; onShop: () => void;
  /** Çevrimiçi masa (OnlineTable verir). */
  online?: MatchOnline;
  /** Çevrimiçi: lobide Otur / Arkadaşla oyna masayı sunucuda açar. */
  onOnline?: (kind: "public" | "create", table: TableConfig) => void }) {
  const { Tile, Icon, keys: K } = V;
  const bank = useWallet();
  // Oyun bitmeden çıkılmışsa (uygulama kapatıldı, geri tuşu vb.) oyuncu yenilmiş sayılır: yarım oyun silinir
  const [forfeited] = useState(() => {
    if (online) return false;
    const s = loadSaved(V);
    if (s && s.state.phase !== "over") { recordMatch(`${V.id}:${s.state.seed}`, false); write(V.saveKey, null); return true; }
    return false;
  });
  const [localSaved, setSaved] = useState<Saved | null>(() => (online ? null : loadSaved(V)));
  // Çevrimiçi: durum sunucudan; ödeme sunucuda yapıldığı için "settled"
  const saved: Saved | null = online
    ? online.state ? { state: online.state, entry: online.entry, prize: online.prize, settled: online.state.phase === "over", payout: online.payout } : null
    : localSaved;
  // Oyunun masa ücretleri (Çiftetelli 100/250/500, Uzay 100/250/500); kayıtlı ücret listede yoksa ilki
  const STAKES = matchStakes(V.id);
  const [entry, setEntry] = useState(() => { const r = read<number>(V.stakeKey); return STAKES.some((x) => x.entry === r) ? r! : STAKES[0].entry; });
  const [intro, setIntro] = useState(false) /* sohbetli masa: ilk girişte nasıl oynanır yerine sohbet kuralları kartı (Menu) */;
  const [introHide, setIntroHide] = useState(false);
  const [friendWait, setFriendWait] = useState(false);
  const [sitWait, setSitWait] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  // Istaka yuvaları (taş kimlikleri; null = boş yuva)
  const [slots, setSlots] = useState<Slots>([]);
  const [leaveAsk, setLeaveAsk] = useState(false);
  /** Dizili taşı atmadan önce sorulan taş (tek taş uyarısı) */
  const [riskyAsk, setRiskyAsk] = useState<number | null>(null);
  useEffect(() => setRiskyAsk(null), [saved?.state.turns]);
  const [msg, setMsg] = useState<string | null>(null);
  const name = settings.name || t("defaultName");
  const sound = settings.sound !== false;

  const save = (s: Saved | null) => { if (online) return; setSaved(s); write(V.saveKey, s); };
  // Yarım oyunu bırakma: yenilgi yazılır, kayıt silinir (masadan ayrıl, geri tuşu, ekrandan çıkış)
  const forfeit = (s: Saved | null) => { if (online) return; if (s && s.state.phase !== "over") recordMatch(`${V.id}:${s.state.seed}`, false); write(V.saveKey, null); };
  const savedRef = useRef(saved);
  savedRef.current = saved;
  // Ekrandan hangi yoldan çıkılırsa çıkılsın yarım oyun devam etmez
  useEffect(() => () => { const s = savedRef.current; if (s && s.state.phase !== "over") forfeit(s); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Android geri tuşu: oyun sürüyorsa önce "Masadan ayrıl" onayı, değilse menüye dönüş
  useEffect(() => {
    const onHwBack = () => { const s = savedRef.current; if (s && s.state.phase !== "over") setLeaveAsk(true); else exit(); };
    window.addEventListener(BACK_EVENT, onHwBack);
    return () => window.removeEventListener(BACK_EVENT, onHwBack);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Sürükle-bırak: desteden / soldakinin taşından ıstakaya, ıstaka içinde yer değiştirme, At'a bırakma
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const suppressClick = useRef(false);
  const dropRef = useRef<(d: Drag) => void>(() => {});
  // Yeni gelen taş birkaç saniye parlar (oyuncu hangi taşın geldiğini görsün)
  const [newId, setNewId] = useState<number | null>(null);
  useEffect(() => {
    if (newId === null) return;
    const id = setTimeout(() => setNewId(null), 3000);
    return () => clearTimeout(id);
  }, [newId]);
  useEffect(() => {
    if (!msg) return;
    const id = setTimeout(() => setMsg(null), 2800);
    return () => clearTimeout(id);
  }, [msg]);

  /** Masadan çıkış: çevrimiçi masada sunucudan kalkılır (oyun sürüyorsa yeri bota geçer). */
  const exit = () => {
    if (online) { if (savedRef.current && savedRef.current.state.phase !== "over") online.leave(); else online.done(); return; }
    save(null);
    onBack();
  };
  /** friend: arkadaşla oynanan 2 kişilik özel oda; değilse oyunun masası (Uzay ve Çiftetelli 2 kişilik). */
  const start = (e = entry, friend = false) => {
    if (online) { online.again?.(); return; }
    const players = friend ? 2 : V.seats ?? 4;
    // Çevrimiçi: masa sunucuda açılır (gerçek oyuncularla eşleşme; boş koltuklara bilgisayar oturur)
    const tb = onOnline ? matchTable(V.id, e, friend) : undefined;
    if (onOnline && tb) { onOnline(friend ? "create" : "public", tb); return; }
    const stake = STAKES.find((x) => x.entry === e) ?? STAKES[0];
    if (!wallet.spend(stake.entry, "masa-giris", V.id)) { setMsg(t("ctNeedChips", { need: stake.entry.toLocaleString() })); return; }
    const pool = botNames().slice().sort(() => Math.random() - 0.5);
    const two = players === 2;
    const state = two
      ? V.newGame([name, pool[0]], [false, true], Date.now() % 1_000_000)
      : V.newGame([name, pool[0], pool[1], pool[2]], [false, true, true, true], Date.now() % 1_000_000);
    setSelected(null);
    setSlots([]);
    setRocket("none");
    stopJingle();
    save({ state, entry: stake.entry, prize: two ? stake.entry * 2 : stake.prize });
  };

  // Kazanınca önce roket fırlar (ateş sesiyle), uçuş bitince sonuç penceresi ve Kumbara gelir.
  // Açılışta zaten bitmiş bir oyun varsa roket yeniden uçmaz.
  useEffect(() => () => stopJingle(), []);
  const [rocket, setRocket] = useState<"none" | "fly" | "done">(() => (loadSaved(V)?.state.phase === "over" ? "done" : "none"));
  const wonNow = saved?.state.phase === "over" && saved.state.winner === ME;
  useEffect(() => { if (wonNow && rocket === "none") setRocket("fly"); }, [wonNow, rocket]);
  // Kaybedince üzüntü müziği (Word Okey'deki gibi); yalnızca oyun gözümüzün önünde bitince, açılışta bitmiş oyunda çalmaz
  const lostNow = saved?.state.phase === "over" && saved.state.winner !== ME && saved.state.winner !== null && saved.state.winner !== undefined;
  const lostWas = useRef(lostNow || saved?.state.phase === "over");
  useEffect(() => {
    if (lostNow && !lostWas.current && sound) playLose();
    lostWas.current = lostNow || saved?.state.phase === "over";
  }, [lostNow, saved?.state.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // Deste bitip atılan taşlar yeniden deste olunca kısa bir uyarı
  const reshuffles = saved?.state.reshuffles ?? 0;
  const reshufflesRef = useRef(reshuffles);
  useEffect(() => {
    if (reshuffles > reshufflesRef.current) setMsg(t("deckReshuffled"));
    reshufflesRef.current = reshuffles;
  }, [reshuffles]);

  // Oyun bitince 9 sn sayaç: sonuç penceresi açıkken masadan ayrılmazsa aynı girişle yeni oyun başlar
  const endShown = saved?.state.phase === "over" && !(saved.state.winner === ME && rocket !== "done");
  const [autoLeft, setAutoLeft] = useState<number | null>(null);
  // Akışta paylaş: Akış sayfası açılmaz, paylaşım arka planda yapılır; oyun sonu sayacı durmadan sürer
  const [shooting, setShooting] = useState(false);
  const [moment, setMoment] = useState<{ seed: number; done?: boolean; err?: string } | null>(null);
  const overRef = useRef<HTMLDivElement>(null);
  const againRef = useRef<() => void>(() => {});
  againRef.current = () => { if (saved) start(saved.entry, saved.state.players.length < (V.seats ?? 4)); };
  useEffect(() => {
    if (!endShown || (online && !online.again)) { setAutoLeft(null); return; }
    let n = AUTO_NEXT_SECONDS;
    setAutoLeft(n);
    const id = window.setInterval(() => {
      n -= 1;
      setAutoLeft(n);
      if (n <= 0) { window.clearInterval(id); againRef.current(); }
    }, 1000);
    return () => window.clearInterval(id);
  }, [endShown, saved?.state.seed]);

  // Oyun bitince ödeme: kazanana ödül, berabere biterse giriş iadesi
  useEffect(() => {
    if (online || !saved || saved.settled || saved.state.phase !== "over") return;
    const w = saved.state.winner;
    const amount = w === ME ? saved.prize : w === null ? saved.entry : 0;
    if (amount > 0) wallet.add(amount, w === ME ? "masa-odul" : "iade", V.id);
    // Başarı oranı (tek çatı): kazanan galibiyet, kaybeden yenilgi; deste biterse (berabere) sayılmaz
    if (w !== null && w !== undefined) recordMatch(`${V.id}:${saved.state.seed}`, w === ME, w === ME ? amount : 0);
    save({ ...saved, settled: true, payout: amount });
  }, [saved]); // eslint-disable-line react-hooks/exhaustive-deps

  // Hamle süresi: sıra oyuncuya gelince sayaç başlar; dolarsa taş otomatik çekilir ve atılır
  const myTurnKey = saved && saved.state.phase !== "over" && saved.state.current === ME ? saved.state.turns : null;
  const [deadline, setDeadline] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    // Çevrimiçi: süre sunucunun verdiği son an (yalnızca sıra bizdeyken çerçeve görünür)
    setDeadline(myTurnKey === null ? null : online ? online.deadline : Date.now() + MATCH_TURN_SECONDS * 1000);
    setNow(Date.now());
  }, [myTurnKey, online?.deadline]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (deadline === null) return;
    // Saniyede bir kez (süre dolduktan sonra da: çevrimiçi masada otomatik hamle istemek için) (saniye sınırında) yenilenir; çerçeve CSS geçişiyle akar
    let id = 0;
    const next = () => { const rem = deadline - Date.now(); return rem > 0 ? (rem % 1000) + 15 : 250; };
    const loop = () => { setNow(Date.now()); id = window.setTimeout(loop, next()); };
    id = window.setTimeout(loop, next());
    return () => window.clearTimeout(id);
  }, [deadline]);
  // Çerçevedeki süre çizgisi arada (saniyede 4 kez) React'e dokunmadan kayar
  useEffect(() => {
    if (deadline === null) return;
    const id = window.setInterval(() => {
      const f = Math.max(0, Math.min(1, (deadline - Date.now()) / (MATCH_TURN_SECONDS * 1000)));
      document.querySelectorAll<HTMLElement>(".ct-rack-row.timed").forEach((el) => el.style.setProperty("--p", `${(f * 100).toFixed(1)}%`));
    }, 250);
    return () => window.clearInterval(id);
  }, [deadline]);
  // Çevrimiçi: süre dolunca sunucudan otomatik hamle istenir (sunucu süreyi kendisi denetler)
  const claimed = useRef<number | null>(null);
  useEffect(() => {
    if (!online || deadline === null || now < deadline + 1700 || claimed.current === deadline) return;
    claimed.current = deadline;
    setSelected(null);
    setMsg(t("ctTimeUp"));
    online.timeout().catch(() => { claimed.current = null; });
  }, [now, deadline]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (online || deadline === null || now < deadline || !saved) return;
    let s = saved.state;
    for (let k = 0; k < 3 && s.phase !== "over" && s.current === ME; k++) s = V.autoStep(s);
    setDeadline(null);
    setSelected(null);
    setMsg(t("ctTimeUp"));
    save({ ...saved, state: s });
  }, [now, deadline]); // eslint-disable-line react-hooks/exhaustive-deps
  const secondsLeft = deadline === null ? null : Math.max(0, Math.ceil((deadline - now) / 1000));
  const timeFrac = deadline === null ? null : Math.min(1, Math.max(0, (deadline - now) / (MATCH_TURN_SECONDS * 1000)));

  // Bilgisayarların sırası: sıra gelince 3 sn düşünür, sonra taş çeker; ardından taş atar
  const state = saved?.state;
  useEffect(() => {
    if (online || !saved || !state || state.phase === "over" || state.current === ME) return;
    const id = setTimeout(() => {
      const next = V.botStep(state);
      if (sound && next.phase === "draw" && next.discards[state.current].length > state.discards[state.current].length) tileSound("discard");
      save({ ...saved, state: next });
    }, state.phase === "draw" ? botThinkMs() : 900);
    return () => clearTimeout(id);
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  // Istaka yuvaları: oyuncunun koyduğu yer korunur; alınan taşın yeri boş kalır
  const layout = useMemo(() => layoutSlots(slots, (V.home && !slots.length ? V.sortRack(state?.players[ME].rack ?? []) : state?.players[ME].rack) ?? [], V.home), [state, slots]);
  const byId = useMemo(() => new Map<number, AnyTile>((state?.players[ME].rack ?? []).map((x) => [x.id, x])), [state]);
  // Yeni oyunun başında ıstaka boş görünür, taşlar sırayla ıstakaya dizilir (dağıtım animasyonu)
  const freshDeal = !!state && state.phase !== "over" && state.discards.every((d) => !d.length);
  const dealing = useDealAnimation(freshDeal ? `${V.id}:${online ? "on" : "off"}:${state!.seed}` : null, state?.players[ME].rack.length ?? 0, sound);
  const rack = useMemo(() => layout.filter((id): id is number => id !== null).map((id) => byId.get(id)!), [layout, byId]);
  // Sayılan çiftlerdeki taşlar yeşil çerçeveyle işaretlenir
  // Gölgeli ıstakada kendi gölgesindeki taş öncelikli sayılır (yeşil çerçeve onda görünür)
  const paired = useMemo(() => {
    const home = V.home;
    if (!home) return V.highlighted(rack);
    const atHome = (x: AnyTile) => home.slotsFor(x.fig ?? "").includes(layout.indexOf(x.id));
    return V.highlighted([...rack.filter(atHome), ...rack.filter((x) => !atHome(x))]);
  }, [rack, layout]); // eslint-disable-line react-hooks/exhaustive-deps

  // Çevrimiçi: sunucudan gelen yeni taş parlar; sürükleyip bırakıldığı yuva varsa oraya oturur
  const pendingAt = useRef<number | null>(null);
  const prevIds = useRef<Set<number> | null>(null);
  const myIds = (state?.players[ME].rack ?? []).map((x) => x.id).join(",");
  useEffect(() => {
    if (!online || !state) return;
    const ids = new Set(state.players[ME].rack.map((x) => x.id));
    const before = prevIds.current;
    prevIds.current = ids;
    if (!before) return;
    const got = [...ids].find((id) => !before.has(id));
    if (got === undefined) return;
    setNewId(got);
    const at = pendingAt.current;
    pendingAt.current = null;
    if (at !== null) {
      const s = layout.slice();
      const from = s.indexOf(got);
      if (from >= 0) s[from] = null;
      setSlots(placeAt(s, at, got));
    }
  }, [myIds]); // eslint-disable-line react-hooks/exhaustive-deps

  if (online && (!saved || !state)) return <div className="page"><p className="muted">{t("connecting")}</p></div>;
  if ((!saved || !state) && sitWait) {
    // Otur: önce bekleme masası; süre dolunca (ya da "Şimdi başlat") boş koltuklara bilgisayar oturur
    const stake = STAKES.find((x) => x.entry === entry) ?? STAKES[0];
    return <TableLobby name={name} entry={entry} prize={V.seats === 2 ? entry * 2 : stake.prize} className={`${V.id}-lobby`} players={V.seats ?? 4} friends={false} onStart={() => { setSitWait(false); start(entry); }} onLeave={() => setSitWait(false)} />;
  }
  if ((!saved || !state) && friendWait) {
    return <TableLobby name={name} entry={entry} prize={entry * 2} className={`${V.id}-lobby`} players={2} friends onStart={() => { setFriendWait(false); start(entry, true); }} onLeave={() => setFriendWait(false)} />;
  }
  if (!saved || !state) {
    return (
      <div className={`lobby ozel-lobby duel-lobby ct-lobby ${V.id}-lobby`}>
        <div className="lobby-felt">
          <button type="button" className="leave-round" onClick={onBack}>{t("leaveTableShort")}</button>
          <div className="seat-top room-seat"><span className="room-radar small" aria-hidden><span><Icon size="1.1em" /></span></span> {t(K.title)} · {t(V.seats === 2 ? "ctTwoPlayers" : "ctFourPlayers")}</div>
          <div className="lobby-me"><Avatar name={name} seat={0} size="md" /><span>{name}</span></div>
          <div className="lobby-panel">
            <div className="lobby-info">
              <div className="room-tag">💬 <MicIcon size="1em" /> {t("sosyeteChat")}</div>
              <div className="room-stake ozel-stake" role="radiogroup" aria-label={t("entry")}>
                {STAKES.map((x) => (
                  <button key={x.entry} type="button" role="radio" aria-checked={entry === x.entry} className={entry === x.entry ? "on" : ""} onClick={() => { setEntry(x.entry); write(V.stakeKey, x.entry); }}>
                    <span><Chips amount={x.entry} /></span>
                    <span className="room-stake-arrow">→ <Chips amount={V.seats === 2 ? x.entry * 2 : x.prize} /></span>
                  </button>
                ))}
              </div>
              {/* Otur: çevrimiçi masa (sunucu açıkken), değilse bilgisayarlarla cihazda */}
              <SitFriendChoices onSit={() => (onOnline || wallet.snapshot.balance < entry ? start() : (setMsg(null), setSitWait(true)))} onFriend={() => (onOnline ? start(entry, true) : setFriendWait(true))} note={t("sosyeteFriendNote")} />
              <LobbyRulesLink onOpen={() => setIntro(true)} />
              {forfeited && !msg && <p className="duel-soon ct-forfeit">⚠️ {t(K.forfeited)}</p>}
              {msg && <p className="duel-soon">{msg} <button type="button" className="link" onClick={onShop}>{t("shop")}</button></p>}
            </div>
          </div>
        </div>
        {intro && (
          <div className="modal-bg duel-intro-bg" onClick={() => setIntro(false)}>
            <div className="modal duel-intro" role="dialog" aria-label={t(K.title)} onClick={(e) => e.stopPropagation()}>
              <h3><Icon /> {t(K.introTitle)}</h3>
              {t(K.introText).split("\n").map((line, i) => <p key={i}>{line}</p>)}
              <label className="duel-intro-hide"><input type="checkbox" checked={introHide} onChange={(e) => setIntroHide(e.target.checked)} /> {t("duelIntroHide")}</label>
              <div className="modal-actions"><button type="button" className="primary duel-intro-ok" onClick={() => { if (introHide) write(V.introKey, "1"); setIntro(false); }}>{t("duelIntroOk")}</button></div>
            </div>
          </div>
        )}
      </div>
    );
  }

  const myTurn = state.current === ME && state.phase !== "over";
  const leftPile = state.discards[prevOf(ME, state.players.length)];
  const leftTop = leftPile[leftPile.length - 1];
  const pairs = Math.min(V.target, V.progress(state.players[ME].rack));
  const sendOnline = (a: MatchAction) => {
    online!.send(a).catch((e: { details?: { code?: string } }) => {
      const code = e?.details?.code ?? "";
      setMsg(code.startsWith("ct_") ? tk(`ctErr_${code.slice(3)}`) : t("err.network" as StringKey));
    });
  };
  /** Taş atma: çevrimiçi masada sunucuya gider. */
  const discardId = (id: number, confirmed = false) => {
    const tile = state.players[ME].rack.find((x) => x.id === id);
    if (!confirmed && tile && V.risky?.(state.players[ME].rack, tile)) { setRiskyAsk(id); return; }
    if (online) { if (sound) tileSound("discard"); setSelected(null); sendOnline({ type: "discard", tileId: id }); return; }
    act((s) => V.discard(s, id), "discard");
  };
  const act = (f: (s: AnyState) => AnyState, snd?: "pick" | "discard") => {
    try {
      const next = f(state);
      if (sound && snd) tileSound(snd);
      setSelected(null);
      save({ ...saved, state: next });
    } catch (e) {
      setMsg(tk(`ctErr_${(e as Error).message}`));
    }
  };
  const onTile = (id: number) => {
    // Seçili taştan sonra başka bir taşa dokununca yer değiştirir (ıstakayı elle dizmek için)
    if (selected !== null && selected !== id) {
      const s = layout.slice();
      const a = s.indexOf(selected), b = s.indexOf(id);
      [s[a], s[b]] = [s[b], s[a]];
      setSlots(s);
      setSelected(null);
      return;
    }
    setSelected(selected === id ? null : id);
  };
  /** Boş yuvaya dokununca seçili taş oraya taşınır. */
  const onSlot = (i: number) => {
    if (selected === null) return;
    const s = layout.slice();
    s[s.indexOf(selected)] = null;
    s[i] = selected;
    setSlots(s);
    setSelected(null);
  };
  const canDraw = myTurn && state.phase === "draw";
  const canDiscard = myTurn && state.phase === "discard";
  /** Desteden çeker ya da soldakinin taşını alır; yeni taş istenen sıraya girer ve parlar. */
  const pull = (kind: "deck" | "take", at?: number | null) => {
    if (!canDraw) return;
    if (online) {
      // Yeni taşın hangi yuvaya bırakıldığı, taş sunucudan gelince uygulanır
      pendingAt.current = at ?? null;
      if (sound) tileSound("pick");
      setSelected(null);
      sendOnline({ type: kind === "deck" ? "draw" : "take" });
      return;
    }
    const before = new Set(state.players[ME].rack.map((x) => x.id));
    try {
      const next = (kind === "deck" ? V.draw ?? drawTile : V.take ?? takeDiscard)(state);
      const got = next.players[ME].rack.find((x) => !before.has(x.id));
      if (got) {
        const free = V.home ? homeIndex(layout, got.fig, V.home) : layout.indexOf(null);
        setSlots(placeAt(layout, at ?? (free >= 0 ? free : layout.length), got.id));
        setNewId(got.id);
      }
      if (sound) tileSound("pick");
      setSelected(null);
      save({ ...saved, state: next });
    } catch (e) {
      setMsg(tk(`ctErr_${(e as Error).message}`));
    }
  };
  /** Bırakma yeri: taşın ortası (parmağın biraz üstü) ıstakadaysa en yakın yuva, At düğmesiyse atış. */
  const resolve = (x: number, y: number, h: number, dragId?: number): Pick<Drag, "target" | "at"> => {
    const py = y - h * 0.45;
    // At düğmesi küçük: taşın ortası ya da parmak üstündeyse atış sayılır
    const el = document.elementFromPoint(x, py)?.closest("[data-drop]") as HTMLElement | null;
    const el2 = document.elementFromPoint(x, y)?.closest("[data-drop]") as HTMLElement | null;
    if (el?.dataset.drop === "discard" || el2?.dataset.drop === "discard") return { target: "discard", at: null };
    const rr = document.querySelector(".ct-rack")?.getBoundingClientRect();
    if (!rr || x < rr.left - 30 || x > rr.right + 30 || py < rr.top - 50 || py > rr.bottom + 30) return { target: null, at: null };
    void dragId;
    let best = -1, bd = Infinity;
    document.querySelectorAll<HTMLElement>(".ct-rack [data-slot]").forEach((e) => {
      const r = e.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const d = (cx - x) ** 2 + ((cy - py) * 1.6) ** 2;
      if (d < bd) { bd = d; best = Number(e.dataset.slot); }
    });
    return { target: "rack", at: best < 0 ? null : best };
  };
  dropRef.current = (d: Drag) => {
    if (d.kind !== "tile") {
      if (d.target === "rack") pull(d.kind, d.at);
      return;
    }
    if (d.id === undefined) return;
    if (d.target === "discard" && canDiscard) { discardId(d.id!); return; }
    if (d.target === "rack" && d.at !== null) {
      // Taş kaldırıldığı yerden çıkar (yeri boş kalır), bırakıldığı yuvaya oturur
      const s = layout.slice();
      const from = s.indexOf(d.id);
      if (from === d.at) return;
      if (from >= 0) s[from] = null;
      setSlots(placeAt(s, d.at, d.id));
      setSelected(null);
      if (sound) tileSound("pick");
    }
  };
  const startDrag = (e: React.PointerEvent, kind: Drag["kind"], id?: number) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (kind !== "tile" && !canDraw) return;
    // Hayalet taş ıstakadaki taş boyutunda görünür
    const ref = document.querySelector(".ct-rack .ct-tile")?.getBoundingClientRect() ?? (e.currentTarget as HTMLElement).getBoundingClientRect();
    dragRef.current = { kind, id, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, w: ref.width, h: ref.height, active: false, target: null, at: null };
    const move = (ev: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      if (!d.active && Math.hypot(ev.clientX - d.sx, ev.clientY - d.sy) < 8) return;
      if (!d.active) { d.active = true; if (sound) tileSound("pick"); }
      Object.assign(d, resolve(ev.clientX, ev.clientY, d.h, d.id), { x: ev.clientX, y: ev.clientY });
      setDrag({ ...d });
    };
    const end = (ok: boolean) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      const d = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      if (!d || !d.active || !ok) return;
      suppressClick.current = true;
      setTimeout(() => (suppressClick.current = false), 120);
      dropRef.current(d);
    };
    const up = () => end(true);
    const cancel = () => end(false);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
  };
  const dragging = drag?.active ? drag : null;
  const dropSlot = dragging?.target === "rack" ? dragging.at : null;
  const ghostTile = dragging?.kind === "take" ? leftTop : dragging?.kind === "tile" ? rack.find((x) => x.id === dragging.id) : undefined;

  const hint = state.phase === "over" ? "" : !myTurn ? t("ctHintOther", { name: state.players[state.current].name })
    : state.phase === "draw" ? t(state.turns === 0 ? K.hintFirst : state.players.length === 2 ? "ctHintDraw2" : "ctHintDraw") : t("ctHintDiscard");
  // Oturma düzeni: sol = bir önceki (taşını aldığım), üst = karşı, sağ = bir sonraki
  const n = state.players.length;
  // 2 kişilik özel odada rakip karşıda (üstte) oturur.
  const seats: [number, string][] = n === 2 ? [[1, "top"]] : [[3, "left"], [2, "top"], [1, "right"]];
  const topSeat = n === 2 ? 1 : 2;
  // Karşıdaki oyuncu üst şeritte (başlıkla aynı sırada); masanın ortası desteye kalır
  const seatView = (i: number, pos: string) => {
    const p = state.players[i];
    const top = state.discards[i][state.discards[i].length - 1];
    // Soldakinin attığı taş işe yarıyorsa yeşil parlar (Çiftetelli'deki "Rakipten al" gibi)
    const useful = n !== 2 && i === prevOf(ME, n) && myTurn && state.phase === "draw" && !!top && !!V.helps?.(state.players[ME].rack, top);
    return (
      <div key={i} className={`ct-seat ct-${pos} ${state.current === i && !over ? "turn" : ""}`}>
        <Avatar name={p.name} seat={i} size="sm" />
        <span className="ct-seat-name">{p.name} · {p.rack.length}</span>
        {n !== 2 && <span className={`ct-pile${useful ? " helpful" : ""}`}>{top ? <Tile tile={top} small extra={i === prevOf(ME, n) && canDraw ? "ct-drag-src" : ""}
          onPointerDown={i === prevOf(ME, n) && canDraw ? (e) => startDrag(e, "take") : undefined}
          onClick={i === prevOf(ME, n) && canDraw ? () => { if (!suppressClick.current) pull("take"); } : undefined} /> : <span className="ct-empty" />}</span>}
        {n !== 2 && i === prevOf(ME, n) && myTurn && state.phase === "draw" && leftTop && <button type="button" className={`ct-take-tag${useful ? " helpful" : ""}`} onClick={() => { if (!suppressClick.current) pull("take"); }}>⬇ {t("ctTake")}</button>}
      </div>
    );
  };
  const over = state.phase === "over";
  const w = state.winner ?? null;

  return (
    <div className={`ct-game ${V.id}-game${n === 2 ? " ct-duo" : ""}`}>
      <div className="ct-top seat-up">
        <span className="ct-title"><Icon /> <span className="ct-title-text">{t(K.title)}</span><span className="table-kumbara tier-kumbara" style={kumbaraBorder(myRate().rate)} aria-label={`${t("kumbara")} ${formatChips(bank.balance)}`}><KumbaraIcon size="1.5em" /><b>{formatChips(bank.balance)}</b></span></span>{seatView(topSeat, "top")}
        <span className="ct-pairs" aria-live="polite">{t(K.progress, { n: pairs, total: V.target })}</span>
        {/* Masadan ayrıl: ana menüdeki Kapat gibi en sağ köşede */}
        <MatchChat room={V.id} chat={online?.chat} voice={online?.voice} names={state.players.map((p) => p.name)} sound={sound} onNote={setMsg} />
        <button type="button" className="ct-leave exit-square" onClick={() => (over ? exit() : setLeaveAsk(true))} aria-label={t("exitShort")} title={t("exitShort")}><ExitIcon /></button>
      </div>
      <div className="ct-table seat-up">
        {seats.filter(([, pos]) => pos !== "top").map(([i, pos]) => seatView(i, pos))}
        {/* İki kişilik oyun: rakibin attığı son taş masanın solunda büyük kutuda (Word 101'deki gibi "Rakipten al") */}
        {n === 2 && (() => {
          const ready = myTurn && state.phase === "draw" && !!leftTop;
          const useful = ready && !!V.helps?.(state.players[ME].rack, leftTop);
          return (
            <div className={`ct-take-box ${ready ? "ready" : ""}${useful ? " helpful" : ""}`} role="button" aria-label={t("duelTakeOpp")} aria-disabled={!ready}
              onPointerDown={ready && canDraw ? (e) => startDrag(e, "take") : undefined}
              onClick={ready && canDraw ? () => { if (!suppressClick.current) pull("take"); } : undefined}>
              {leftTop ? <Tile tile={leftTop} extra="ct-drag-src" /> : <span className="ct-empty" />}
              <span className="ct-take-label">{t("duelTakeOpp")}</span>
            </div>
          );
        })()}
        <div className="ct-center">
          {/* Diz ve At: ıstakada yer açmak için destenin iki yanında */}
          <div className="ct-center-row">
            {!V.home && <button type="button" className="ct-sort" onClick={() => { let ids: Slots; if (V.home) ids = layoutSlots(Array(RACK_SLOTS).fill(null), V.sortRack(rack), V.home); else { ids = V.sortRack(rack).map((x) => x.id); while (ids.length < RACK_SLOTS) ids.push(null); } setSlots(ids); setSelected(null); }}>↕ {t("ctSort")}</button>}
            <button type="button" className={`ct-deck ${myTurn && state.phase === "draw" ? "ready" : ""}`} disabled={!canDraw} onPointerDown={(e) => startDrag(e, "deck")} onClick={() => { if (!suppressClick.current) pull("deck"); }} aria-label={t("ctDeck")}>
              <span className="ct-deck-n">{state.deck.length}</span>
              <span>{t("ctDeckDraw")}</span>
            </button>
            <button type="button" data-drop="discard" className={`ct-discard ${canDiscard && (selected !== null || dragging?.kind === "tile") ? "ready" : ""} ${dragging?.target === "discard" ? "over" : ""}`}
              disabled={!(myTurn && state.phase === "discard")}
              onClick={() => (selected === null ? setMsg(t("ctPickTile")) : discardId(selected))}>➜ {t("ctDiscard")}</button>
          </div>
          <p className="ct-hint">{hint}</p>
        </div>
      </div>
      {/* Hamle süresi: Word Okey'deki gibi ıstakanın çevresinde azalan renkli çerçeve + köşede saniye */}
      <div className={`ct-rack-row ${timeFrac !== null ? "timed" : ""}`}
        style={timeFrac !== null ? ({ "--p": `${(timeFrac * 100).toFixed(1)}%`, "--tc": timeFrac > 0.5 ? "var(--timer-green)" : timeFrac > 0.2 ? "var(--timer-yellow)" : "var(--timer-red)" } as CSSProperties) : undefined}>
        {secondsLeft !== null && timeFrac !== null && (
          <span className={`timer-badge ct-timer-badge ${secondsLeft <= 10 ? "urgent" : ""}`} style={{ background: timeFrac > 0.5 ? "var(--timer-green)" : timeFrac > 0.2 ? "var(--timer-yellow)" : "var(--timer-red)" }} role="timer" aria-label={t("ctTimer", { n: secondsLeft })}>⏱ {shortLeft(secondsLeft)}</span>
        )}
        <div className={`ct-rack ${dragging?.target === "rack" ? "drop-over" : ""} ${dealing ? "dealing" : ""}`} role="list" style={V.cols ? { gridTemplateColumns: `repeat(${V.cols}, minmax(0, 1fr))` } : undefined}>
          {layout.map((id, i) => {
            const x = id !== null ? byId.get(id) : undefined;
            const ghost = !x ? V.home?.ghosts[i] : undefined;
            return (
              <div key={i} data-slot={i} className={`ct-slot ${x ? "" : "empty"} ${dropSlot === i ? "target" : ""}`} style={dealing && x ? dealStyle(layout.slice(0, i).filter((y) => y !== null).length) : undefined}
                onClick={x ? undefined : () => onSlot(i)}>
                {!x && !ghost && V.home?.marks?.[i] && <span className="ct-slot-mark" aria-hidden="true">{[...t(V.home.marks[i] as never)].map((c, k) => <span key={k}>{c}</span>)}</span>}
                {!x && !ghost && V.home?.markLines?.[i] && <span className="ct-slot-mark ct-slot-lines" aria-hidden="true">{V.home.markLines[i].map((k) => <span key={k}>{t(k as never)}</span>)}</span>}
                {ghost && <span className="ct-slot-ghost" aria-hidden="true"><Tile tile={{ id: -1 - i, fig: ghost } as AnyTile} extra="ghost" /></span>}
                {x && <Tile key={x.id} tile={x} paired={paired.has(x.id)} selected={selected === x.id}
                  extra={`${x.id === newId ? "new" : ""} ${dragging?.kind === "tile" && dragging.id === x.id ? "dragged" : ""}`}
                  onPointerDown={(e) => startDrag(e, "tile", x.id)}
                  onClick={() => { if (!suppressClick.current) onTile(x.id); }} />}
              </div>
            );
          })}
        </div>
      </div>
      {msg && <div className="ct-msg" role="status" onClick={() => setMsg(null)}>{msg}</div>}
      {dragging && (
        <div className="ct-ghost" style={{ left: dragging.x, top: dragging.y, width: dragging.w, height: dragging.h }} aria-hidden>
          {ghostTile ? <Tile tile={ghostTile} /> : <span className="ct-tile ct-back"><span>?</span></span>}
        </div>
      )}

      {riskyAsk !== null && myTurn && state.phase === "discard" && (
        <div className="modal-bg" onClick={() => setRiskyAsk(null)}>
          <div className="modal quit-modal risky-modal" role="alertdialog" onClick={(e) => e.stopPropagation()}>
            <h3>⚠️ {t("ctRiskyTitle")}</h3>
            <p>{t("ctRiskyAsk")}</p>
            <div className="modal-actions">
              <button type="button" className="primary" onClick={() => setRiskyAsk(null)}>{t("cancel")}</button>
              <button type="button" className="danger" onClick={() => { const id = riskyAsk; setRiskyAsk(null); if (myTurn && state.phase === "discard") discardId(id, true); }}>{t("ctRiskyYes")}</button>
            </div>
          </div>
        </div>
      )}
      {leaveAsk && (
        <div className="modal-bg" onClick={() => setLeaveAsk(false)}>
          <div className="modal quit-modal" role="alertdialog" onClick={(e) => e.stopPropagation()}>
            <h3>🚪 {t("ctLeaveTitle")}</h3>
            <p>{t("ctLeaveAsk", { n: saved.entry.toLocaleString() })}</p>
            <div className="modal-actions">
              <button type="button" className="danger" onClick={() => { setLeaveAsk(false); forfeit(saved); exit(); }}>{t("ctLeaveYes")}</button>
              <button type="button" onClick={() => setLeaveAsk(false)}>{t("ctLeaveLater")}</button>
            </div>
          </div>
        </div>
      )}
      {over && w === ME && rocket === "fly" && <RocketLaunch sound={sound} vibration={settings.vibration !== false} onDone={() => setRocket("done")} />}
      {over && !(w === ME && rocket !== "done") && (
        <div className="modal-bg">
          <div ref={overRef} className="modal ct-over" role="dialog">
            {/* Kazanınca Word Okey'deki gibi: çipler rakiplerden uçup Kumbara'ya düşer */}
            {w === ME && saved.settled && (saved.payout ?? 0) > 0 ? <WinKumbara prize={saved.payout!} from=".ct-seat" sound={sound} vibration={settings.vibration !== false} />
              : <h3>{w === ME ? `🎉 ${t(K.win)}` : w === null ? `🤝 ${t("ctDrawn")}` : <><Icon /> {t(K.lost, { name: state.players[w].name })}</>}</h3>}
            {w !== ME && <p>{w === null ? <>{t("ctRefund")} <Chips amount={saved.entry} /></> : t("ctLostChips", { n: saved.entry.toLocaleString() })}</p>}
            <div className="modal-actions no-shot">
              {(!online || online.again) && <button type="button" className="primary ct-again" onClick={() => start(saved.entry, saved.state.players.length < (V.seats ?? 4))}>{t("ctAgain")}{autoLeft !== null && autoLeft > 0 ? ` · ${autoLeft}` : ""}</button>}
              <button type="button" className="ct-menu" onClick={exit}>{t("ctMenu")}</button>
            </div>
            {autoLeft !== null && autoLeft > 0 && <p className="muted small next-auto no-shot">{t("autoNextIn", { n: autoLeft })}</p>}
            {msg && <p className="duel-soon">{msg}</p>}
            {/* Kazanılan oyunun anı: pencerenin ekran görüntüsü Akış'ta paylaşılabilir (oyuncu isterse) */}
            {w === ME && (
              <>
                <button type="button" className="feed-moment-btn no-shot" disabled={shooting || (moment?.seed === saved.state.seed && moment.done)} onClick={async () => {
                  const seed = saved.state.seed;
                  setShooting(true);
                  window.dispatchEvent(new Event(WIN_COUNT_FINISH));
                  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
                  try {
                    const image = overRef.current ? await captureElement(overRef.current) : null;
                    if (!image) throw new Error("capture");
                    await shareMomentNow(image);
                    setMoment({ seed, done: true });
                  } catch (e) {
                    setMoment({ seed, err: momentShareError(e) });
                  } finally { setShooting(false); }
                }}>{moment?.seed === saved.state.seed && moment.done ? `✅ ${t("feedMomentShared")}` : `📸 ${t("feedShareMoment")}`}</button>
                {moment?.seed === saved.state.seed && moment.err && <p className="muted small">{moment.err}</p>}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
