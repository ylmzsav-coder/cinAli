/**
 * Çifte Telli: masa seçimi (giriş ücreti), oyun ekranı ve sonuç penceresi.
 * Diğer üç oyuncu şimdilik bilgisayar. Oyun bitmeden masadan çıkılırsa yenilgi sayılır, yarım oyun silinir.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { BACK_EVENT } from "../backButton";
import { CState, CTile, FigId, PAIRS_TO_WIN, SPECIES, botStep, discardTile, drawTile, newCifte, pairCount, prevOf, speciesOf, sexOf, takeDiscard, autoStep } from "../cifte/engine";
import type { ReactNode } from "react";
import { FigPhoto, JokerArt } from "../cifte/art";
import { CIFTE_STAKES, CIFTE_TURN_SECONDS } from "../economy/config";
import { wallet } from "../economy/wallet";
import { recordMatch } from "../stats";
import { botNames, t, tk, type StringKey } from "../i18n";
import { tileSound } from "../feedback";
import type { Settings } from "../storage";
import { Avatar } from "./Profile";
import { Chips } from "./Chips";
import { TwoHeartsIcon } from "./TwoHearts";
import { WinKumbara } from "./WinKumbara";
import { SitFriendChoices } from "./Lobby";

const ME = 0;
const SAVE_KEY = "wordokey.cifte";
const STAKE_KEY = "wordokey.cifteStake";
const INTRO_KEY = "wordokey.cifteIntroHide";

interface Drag {
  kind: "deck" | "take" | "tile";
  id?: number;
  x: number; y: number; sx: number; sy: number; w: number; h: number;
  active: boolean;
  target: "rack" | "discard" | null;
  /** Istakada bırakılacak yuva */
  at: number | null;
}

/** Herhangi bir çek-at oyununun durumu (Çifte Telli: hayvan figürleri, Uzay: gök cisimleri). */
type AnyState = CState<string>;
type AnyTile = CTile<string>;
interface Saved { state: AnyState; entry: number; prize: number; settled?: boolean; payout?: number }

/** Taş bileşeninin özellikleri (Çifte Telli ve Uzay taşları aynı yerleşimi kullanır). */
export interface TileProps {
  tile: AnyTile; selected?: boolean; onClick?: () => void; small?: boolean; paired?: boolean; extra?: string; onPointerDown?: (e: React.PointerEvent) => void;
}

/**
 * Çek-at oyunu tanımı: masa, ıstaka, sürükle-bırak, süre ve ödeme ortak; kurallar, taşlar ve metinler oyuna özgü.
 * Çifte Telli ve Uzay bu tanımla aynı ekranı kullanır.
 */
export interface Variant {
  /** Cüzdan kayıtlarındaki oyun adı ve kök CSS sınıfı */
  id: "cifte" | "uzay";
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
  /** Istakanın ilerlemesi (Çifte Telli: çift sayısı, Uzay: farklı sembol sayısı) ve hedef */
  progress: (rack: AnyTile[]) => number;
  target: number;
  sortRack: (rack: AnyTile[]) => AnyTile[];
  /** Sayılan (yeşil çerçeveli) taşlar */
  highlighted: (rack: AnyTile[]) => Set<number>;
  Tile: (p: TileProps) => ReactNode;
  /** Istakadaki sabit yerler (Uzay): her yuvada soluk "gölge" taş durur, taş kendi gölgesine oturur. */
  home?: Home;
}

/** Gölgeli ıstaka: yuva başına gölge sembolü ve her sembolün yerleşeceği yuvalar (sırayla). */
export interface Home { ghosts: (string | null)[]; slotsFor: (fig: string) => number[] }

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
export const loadCifte = (): Saved | null => loadSaved(CIFTE);
/** Ana menü için: yarım kalan Çifte Telli oyunu var mı? */
export const cifteWaiting = () => { const s = loadCifte(); return !!s && s.state.phase !== "over"; };
// (Çıkınca yenilmiş sayıldığı için ana menüde "devam et" gösterilmez.)

/** Taş üzerindeki ad (ör. HOROZ, TAVUK; adı aynı olanlarda GORİL (E), GORİL (D)). */
export const figName = (f: FigId | null) => {
  if (!f) return tk("ctFig_joker");
  const name = tk(`ctFig_${f}`);
  // Erkeğiyle dişisinin adı aynı olan hayvanlarda (aslan, goril, Tarzan) adın sonuna (E) / (D) eklenir
  const sp = speciesOf(f);
  if (tk(`ctFig_${sp}-e`) !== tk(`ctFig_${sp}-d`)) return name;
  return `${name} (${t(sexOf(f) === "e" ? "ctSexE" : "ctSexD")})`;
};

export function FigTile({ tile, selected, onClick, small, paired, extra, onPointerDown }: TileProps) {
  const f = tile.fig as FigId | null;
  const name = figName(f);
  return (
    <button type="button" className={`ct-tile ${selected ? "sel" : ""} ${small ? "small" : ""} ${f ? "" : "joker"} ${paired ? "paired" : ""} ${extra ?? ""}`} onClick={onClick} onPointerDown={onPointerDown} data-id={tile.id} aria-label={name} aria-pressed={selected}>
      <span className="ct-art">
        {f ? <FigPhoto fig={f} /> : <JokerArt />}
      </span>
      <span className="ct-name">{name}</span>
    </button>
  );
}

/**
 * Sayılan çiftler (her hayvandan bir çift): önce erkek + dişi, sonra eşi eksik taş + Joker,
 * artan iki Joker da bir çift. Dönen her dizi bir çifttir (taş kimlikleri).
 */
function pairsOf(rack: CTile[]): number[][] {
  const jokers = rack.filter((x) => !x.fig).map((x) => x.id);
  const pairs: number[][] = [];
  const halves: number[] = [];
  for (const s of SPECIES) {
    const e = rack.find((x) => x.fig === `${s}-e`);
    const d = rack.find((x) => x.fig === `${s}-d`);
    if (e && d) pairs.push([e.id, d.id]);
    else if (e || d) halves.push((e ?? d)!.id);
  }
  for (const h of halves) { if (!jokers.length) break; pairs.push([h, jokers.shift()!]); }
  while (jokers.length >= 2 && pairs.length < SPECIES.length) pairs.push([jokers.shift()!, jokers.shift()!]);
  return pairs;
}

/** Istakayı dizer: önce çiftler (erkek + dişi yan yana, okeydeki per gibi), sonra kalan taşlar hayvanlara göre. */
function sortRack(rack: CTile[]): CTile[] {
  const byId = new Map(rack.map((x) => [x.id, x]));
  const used = new Set<number>();
  const out: CTile[] = [];
  for (const p of pairsOf(rack)) for (const id of p) { used.add(id); out.push(byId.get(id)!); }
  const key = (x: CTile) => (x.fig ? SPECIES.indexOf(speciesOf(x.fig)) * 2 + (sexOf(x.fig) === "e" ? 0 : 1) : 99);
  return out.concat(rack.filter((x) => !used.has(x.id)).sort((a, b) => key(a) - key(b)));
}

/** Istaka yuvası sayısı: iki sıra × 8 (en çok 15 taş; boş yuvalar oyuncunun istediği gibi dizmesi için). */
export const RACK_SLOTS = 18; // 9 sütun × 2 sıra (Diz ve At ıstakanın üstünde, destenin yanında)
type Slots = (number | null)[];

/**
 * Kayıtlı yuvalar + eldeki taşlar → güncel yuvalar (okey ıstakası gibi): ıstakadan çıkan taşın
 * yeri boş kalır, ıstakaya yeni gelen taş (yeri belirtilmemişse) ilk boş yuvaya oturur.
 */
export function layoutSlots(slots: Slots, rack: { id: number; fig?: string | null }[], home?: Home): Slots {
  const ids = new Set(rack.map((x) => x.id));
  const seen = new Set<number>();
  const out: Slots = Array.from({ length: Math.max(RACK_SLOTS, slots.length) }, (_, i) => {
    const v = slots[i] ?? null;
    if (v === null || !ids.has(v) || seen.has(v)) return null;
    seen.add(v);
    return v;
  });
  for (const x of rack) {
    if (seen.has(x.id)) continue;
    const j = home ? homeIndex(out, x.fig, home) : out.indexOf(null);
    if (j >= 0 && j < out.length) out[j] = x.id; else out.push(x.id);
    seen.add(x.id);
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

/** Çifte Telli tanımı */
/**
 * Gölgeli ıstaka (9 sütun × 2 sıra): her hayvan bir sütun; erkeği üst rafta, dişisi aynı hizada alt rafta.
 * Soldan sağa aslan, koç-koyun, boğa-inek, horoz-tavuk, geyik, goril, Tarzan.
 * Joker'in sabit yeri yoktur; sağdaki iki sütun Joker ve fazla taşlar içindir.
 */
const CIFTE_SLOTS: Record<string, number> = Object.fromEntries(
  SPECIES.flatMap((sp, k) => [[`${sp}-e`, k], [`${sp}-d`, 9 + k]]),
);
const CIFTE_HOME: Home = {
  ghosts: Array.from({ length: RACK_SLOTS }, (_, i) => Object.keys(CIFTE_SLOTS).find((f) => CIFTE_SLOTS[f] === i) ?? null),
  slotsFor: (fig) => (fig in CIFTE_SLOTS ? [CIFTE_SLOTS[fig]] : []),
};

export const CIFTE: Variant = {
  id: "cifte", saveKey: SAVE_KEY, stakeKey: STAKE_KEY, introKey: INTRO_KEY, version: 2,
  Icon: TwoHeartsIcon,
  keys: { title: "ctTitle", introTitle: "ctIntroTitle", introText: "ctIntroText", progress: "ctPairs", hintFirst: "ctHintFirst", forfeited: "ctForfeited", win: "ctWin", lost: "ctLost" },
  newGame: (n, b, seed) => newCifte(n, b, seed) as AnyState,
  botStep: (s) => botStep(s as CState) as AnyState,
  autoStep: (s) => autoStep(s as CState) as AnyState,
  discard: (s, id) => discardTile(s as CState, id) as AnyState,
  progress: (rack) => pairCount(rack as CTile[]),
  target: PAIRS_TO_WIN,
  sortRack: (rack) => sortRack(rack as CTile[]),
  highlighted: (rack) => new Set(pairsOf(rack as CTile[]).flat()),
  home: CIFTE_HOME,
  Tile: FigTile,
};

export function CifteTelli(p: { settings: Settings; onBack: () => void; onShop: () => void }) {
  return <MatchGame variant={CIFTE} {...p} />;
}

export function MatchGame({ variant: V, settings, onBack, onShop }: { variant: Variant; settings: Settings; onBack: () => void; onShop: () => void }) {
  const { Tile, Icon, keys: K } = V;
  // Oyun bitmeden çıkılmışsa (uygulama kapatıldı, geri tuşu vb.) oyuncu yenilmiş sayılır: yarım oyun silinir
  const [forfeited] = useState(() => {
    const s = loadSaved(V);
    if (s && s.state.phase !== "over") { recordMatch(`${V.id}:${s.state.seed}`, false); write(V.saveKey, null); return true; }
    return false;
  });
  const [saved, setSaved] = useState<Saved | null>(() => loadSaved(V));
  const [entry, setEntry] = useState(() => read<number>(V.stakeKey) ?? CIFTE_STAKES[0].entry);
  const [intro, setIntro] = useState(() => read<string>(V.introKey) !== "1");
  const [introHide, setIntroHide] = useState(false);
  const [friendSoon, setFriendSoon] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  // Istaka yuvaları (taş kimlikleri; null = boş yuva)
  const [slots, setSlots] = useState<Slots>([]);
  const [leaveAsk, setLeaveAsk] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const name = settings.name || t("defaultName");
  const sound = settings.sound !== false;

  const save = (s: Saved | null) => { setSaved(s); write(V.saveKey, s); };
  // Yarım oyunu bırakma: yenilgi yazılır, kayıt silinir (masadan ayrıl, geri tuşu, ekrandan çıkış)
  const forfeit = (s: Saved | null) => { if (s && s.state.phase !== "over") recordMatch(`${V.id}:${s.state.seed}`, false); write(V.saveKey, null); };
  const savedRef = useRef(saved);
  savedRef.current = saved;
  // Ekrandan hangi yoldan çıkılırsa çıkılsın yarım oyun devam etmez
  useEffect(() => () => { const s = savedRef.current; if (s && s.state.phase !== "over") forfeit(s); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Android geri tuşu: oyun sürüyorsa önce "Masadan ayrıl" onayı, değilse menüye dönüş
  useEffect(() => {
    const onHwBack = () => { const s = savedRef.current; if (s && s.state.phase !== "over") setLeaveAsk(true); else { save(null); onBack(); } };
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

  const start = (e = entry) => {
    const stake = CIFTE_STAKES.find((x) => x.entry === e) ?? CIFTE_STAKES[0];
    if (!wallet.spend(stake.entry, "masa-giris", V.id)) { setMsg(t("ctNeedChips", { need: stake.entry.toLocaleString() })); return; }
    const pool = botNames().slice().sort(() => Math.random() - 0.5);
    const state = V.newGame([name, pool[0], pool[1], pool[2]], [false, true, true, true], Date.now() % 1_000_000);
    setSelected(null);
    setSlots([]);
    save({ state, entry: stake.entry, prize: stake.prize });
  };

  // Oyun bitince ödeme: kazanana ödül, berabere biterse giriş iadesi
  useEffect(() => {
    if (!saved || saved.settled || saved.state.phase !== "over") return;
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
    setDeadline(myTurnKey === null ? null : Date.now() + CIFTE_TURN_SECONDS * 1000);
    setNow(Date.now());
  }, [myTurnKey]);
  useEffect(() => {
    if (deadline === null) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [deadline]);
  useEffect(() => {
    if (deadline === null || now < deadline || !saved) return;
    let s = saved.state;
    for (let k = 0; k < 3 && s.phase !== "over" && s.current === ME; k++) s = V.autoStep(s);
    setDeadline(null);
    setSelected(null);
    setMsg(t("ctTimeUp"));
    save({ ...saved, state: s });
  }, [now, deadline]); // eslint-disable-line react-hooks/exhaustive-deps
  const secondsLeft = deadline === null ? null : Math.max(0, Math.ceil((deadline - now) / 1000));
  const timeFrac = deadline === null ? null : Math.min(1, Math.max(0, (deadline - now) / (CIFTE_TURN_SECONDS * 1000)));

  // Bilgisayarların sırası
  const state = saved?.state;
  useEffect(() => {
    if (!saved || !state || state.phase === "over" || state.current === ME) return;
    const id = setTimeout(() => {
      const next = V.botStep(state);
      if (sound && next.phase === "draw") tileSound("discard");
      save({ ...saved, state: next });
    }, state.phase === "draw" ? 650 : 900);
    return () => clearTimeout(id);
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  // Istaka yuvaları: oyuncunun koyduğu yer korunur; alınan taşın yeri boş kalır
  const layout = useMemo(() => layoutSlots(slots, (V.home && !slots.length ? V.sortRack(state?.players[ME].rack ?? []) : state?.players[ME].rack) ?? [], V.home), [state, slots]);
  const byId = useMemo(() => new Map<number, AnyTile>((state?.players[ME].rack ?? []).map((x) => [x.id, x])), [state]);
  const rack = useMemo(() => layout.filter((id): id is number => id !== null).map((id) => byId.get(id)!), [layout, byId]);
  // Sayılan çiftlerdeki taşlar yeşil çerçeveyle işaretlenir
  // Gölgeli ıstakada kendi gölgesindeki taş öncelikli sayılır (yeşil çerçeve onda görünür)
  const paired = useMemo(() => {
    const home = V.home;
    if (!home) return V.highlighted(rack);
    const atHome = (x: AnyTile) => home.slotsFor(x.fig ?? "").includes(layout.indexOf(x.id));
    return V.highlighted([...rack.filter(atHome), ...rack.filter((x) => !atHome(x))]);
  }, [rack, layout]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!saved || !state) {
    return (
      <div className={`lobby ozel-lobby duel-lobby ct-lobby ${V.id}-lobby`}>
        <div className="lobby-felt">
          <button type="button" className="leave-round" onClick={onBack}>{t("leaveTableShort")}</button>
          <div className="seat-top room-seat"><span className="room-radar small" aria-hidden><span><Icon size="1.1em" /></span></span> {t(K.title)} · {t("ctFourPlayers")}</div>
          <div className="lobby-me"><Avatar name={name} seat={0} size="md" /><span>{name}</span></div>
          <div className="lobby-panel">
            <div className="lobby-info">
              <div className="room-stake ozel-stake" role="radiogroup" aria-label={t("entry")}>
                {CIFTE_STAKES.map((x) => (
                  <button key={x.entry} type="button" role="radio" aria-checked={entry === x.entry} className={entry === x.entry ? "on" : ""} onClick={() => { setEntry(x.entry); write(V.stakeKey, x.entry); }}>
                    <span><Chips amount={x.entry} /></span>
                    <span className="room-stake-arrow">→ <Chips amount={x.prize} /></span>
                  </button>
                ))}
              </div>
              {/* Otur: çevrimiçi eşleşme açılana kadar bilgisayarlarla başlar */}
              <SitFriendChoices onSit={() => start()} onFriend={() => setFriendSoon(true)} note={t("soon")} friendSoon />
              {friendSoon && <p className="duel-soon">{t("duelFriendSoon")}</p>}
              <button type="button" className="link ct-rules-link" onClick={() => setIntro(true)}>📖 {t("ctRules")}</button>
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
  const leftPile = state.discards[prevOf(ME)];
  const leftTop = leftPile[leftPile.length - 1];
  const pairs = Math.min(V.target, V.progress(state.players[ME].rack));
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
    const before = new Set(state.players[ME].rack.map((x) => x.id));
    try {
      const next = (kind === "deck" ? drawTile : takeDiscard)(state);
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
    const el = document.elementFromPoint(x, py)?.closest("[data-drop]") as HTMLElement | null;
    if (el?.dataset.drop === "discard") return { target: "discard", at: null };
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
    if (d.target === "discard" && canDiscard) { act((s) => V.discard(s, d.id!), "discard"); return; }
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
    : state.phase === "draw" ? t("ctHintDraw") : state.turns === 0 ? t(K.hintFirst) : t("ctHintDiscard");
  // Oturma düzeni: sol = bir önceki (taşını aldığım), üst = karşı, sağ = bir sonraki
  const seats: [number, string][] = [[3, "left"], [2, "top"], [1, "right"]];
  // Uzay: karşıdaki oyuncu üst şeritte (başlıkla aynı sırada); masanın ortası desteye kalır
  const seatUp = V.id === "uzay";
  const seatView = (i: number, pos: string) => {
    const p = state.players[i];
    const top = state.discards[i][state.discards[i].length - 1];
    return (
      <div key={i} className={`ct-seat ct-${pos} ${state.current === i && !over ? "turn" : ""}`}>
        <Avatar name={p.name} seat={i} size="sm" />
        <span className="ct-seat-name">{p.name} · {p.rack.length}</span>
        <span className="ct-pile">{top ? <Tile tile={top} small extra={i === prevOf(ME) && canDraw ? "ct-drag-src" : ""}
          onPointerDown={i === prevOf(ME) && canDraw ? (e) => startDrag(e, "take") : undefined}
          onClick={i === prevOf(ME) && canDraw ? () => { if (!suppressClick.current) pull("take"); } : undefined} /> : <span className="ct-empty" />}</span>
        {i === prevOf(ME) && myTurn && state.phase === "draw" && leftTop && <span className="ct-take-tag">⬇ {t("ctTake")}</span>}
      </div>
    );
  };
  const over = state.phase === "over";
  const w = state.winner ?? null;

  return (
    <div className={`ct-game ${V.id}-game`}>
      <div className={`ct-top ${seatUp ? "seat-up" : ""}`}>
        {seatUp
          ? <><span className="ct-title"><Icon /> {t(K.title)}</span>{seatView(2, "top")}</>
          : <span className="ct-title"><Icon /> {t(K.title)} · {t("toWinner")} <Chips amount={saved.prize} /></span>}
        <span className="ct-pairs" aria-live="polite">{t(K.progress, { n: pairs, total: V.target })}</span>
        {/* Masadan ayrıl: ana menüdeki Kapat gibi en sağ köşede */}
        <button type="button" className="ct-leave" onClick={() => (over ? (save(null), onBack()) : setLeaveAsk(true))}>{t("leaveTableShort")}</button>
      </div>
      <div className={`ct-table ${seatUp ? "seat-up" : ""}`}>
        {seats.filter(([, pos]) => !(seatUp && pos === "top")).map(([i, pos]) => seatView(i, pos))}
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
              onClick={() => (selected === null ? setMsg(t("ctPickTile")) : act((s) => V.discard(s, selected), "discard"))}>➜ {t("ctDiscard")}</button>
          </div>
          <p className="ct-hint">{hint}</p>
        </div>
      </div>
      {/* Hamle süresi: Word Okey'deki gibi ıstakanın çevresinde azalan renkli çerçeve + köşede saniye */}
      <div className={`ct-rack-row ${timeFrac !== null ? "timed" : ""}`}
        style={timeFrac !== null ? ({ "--p": `${(timeFrac * 100).toFixed(1)}%`, "--tc": timeFrac > 0.5 ? "var(--timer-green)" : timeFrac > 0.2 ? "var(--timer-yellow)" : "var(--timer-red)" } as CSSProperties) : undefined}>
        {secondsLeft !== null && timeFrac !== null && (
          <span className={`timer-badge ct-timer-badge ${secondsLeft <= 10 ? "urgent" : ""}`} style={{ background: timeFrac > 0.5 ? "var(--timer-green)" : timeFrac > 0.2 ? "var(--timer-yellow)" : "var(--timer-red)" }} role="timer" aria-label={t("ctTimer", { n: secondsLeft })}>⏱ {secondsLeft}</span>
        )}
        <div className={`ct-rack ${dragging?.target === "rack" ? "drop-over" : ""}`} role="list">
          {layout.map((id, i) => {
            const x = id !== null ? byId.get(id) : undefined;
            const ghost = !x ? V.home?.ghosts[i] : undefined;
            return (
              <div key={i} data-slot={i} className={`ct-slot ${x ? "" : "empty"} ${dropSlot === i ? "target" : ""}`}
                onClick={x ? undefined : () => onSlot(i)}>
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

      {leaveAsk && (
        <div className="modal-bg" onClick={() => setLeaveAsk(false)}>
          <div className="modal quit-modal" role="alertdialog" onClick={(e) => e.stopPropagation()}>
            <h3>🚪 {t("ctLeaveTitle")}</h3>
            <p>{t("ctLeaveAsk", { n: saved.entry.toLocaleString() })}</p>
            <div className="modal-actions">
              <button type="button" className="danger" onClick={() => { setLeaveAsk(false); forfeit(saved); save(null); onBack(); }}>{t("ctLeaveYes")}</button>
              <button type="button" onClick={() => setLeaveAsk(false)}>{t("ctLeaveLater")}</button>
            </div>
          </div>
        </div>
      )}
      {over && (
        <div className="modal-bg">
          <div className="modal ct-over" role="dialog">
            {/* Kazanınca Word Okey'deki gibi: çipler rakiplerden uçup Kumbara'ya düşer */}
            {w === ME && saved.settled && (saved.payout ?? 0) > 0 ? <WinKumbara prize={saved.payout!} from=".ct-seat" sound={sound} vibration={settings.vibration !== false} />
              : <h3>{w === ME ? `🎉 ${t(K.win)}` : w === null ? `🤝 ${t("ctDrawn")}` : <><Icon /> {t(K.lost, { name: state.players[w].name })}</>}</h3>}
            {w !== null && <div className="ct-win-rack">{V.sortRack(state.players[w].rack).map((x) => <Tile key={x.id} tile={x} small />)}</div>}
            {w !== ME && <p>{w === null ? <>{t("ctRefund")} <Chips amount={saved.entry} /></> : t("ctLostChips", { n: saved.entry.toLocaleString() })}</p>}
            <div className="modal-actions">
              <button type="button" className="primary ct-again" onClick={() => start(saved.entry)}>{t("ctAgain")}</button>
              <button type="button" onClick={() => { save(null); onBack(); }}>{t("ctMenu")}</button>
            </div>
            {msg && <p className="duel-soon">{msg}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
