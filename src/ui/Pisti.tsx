/**
 * Pişti ekranı: masa seçimi (giriş ücreti), oyun masası ve sonuç penceresi.
 * Kâğıt parmakla ortaya sürüklenir; yeterince yukarı (ortaya) taşınınca bırakıldığı yerde masaya düşer
 * (kâğıda dokunup bir daha dokunmak da atar). Sunucu açıkken (CLOUD) masa çevrimiçidir; değilse cihazda
 * bilgisayara karşı oynanır. Oyun bitmeden masadan çıkılırsa yenilgi sayılır.
 * Kâğıt yüzleri kamu malı (CC0) klasik İngiliz desenli destedir (public/cards); arkası oyunun özgün çizimidir.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { BACK_EVENT } from "../backButton";
import { botStep, newPisti, playCard, takes, VERSION, type Card, type PState } from "../pisti/engine";
import { pistiView, type PistiView } from "../pisti/view";
import { MATCH_TURN_SECONDS, matchStakes } from "../economy/config";
import { wallet } from "../economy/wallet";
import { useWallet } from "../economy/useWallet";
import { formatChips, kumbaraBorder, matchTable, type TableConfig } from "../economy/tables";
import { myRate, recordMatch } from "../stats";
import { botNames, t, tk, type StringKey } from "../i18n";
import { tileSound, pop } from "../feedback";
import { dealStyle, useDealAnimation } from "./deal";
import type { Settings } from "../storage";
import { Avatar } from "./Profile";
import { Chips } from "./Chips";
import { KumbaraIcon } from "./Kumbara";
import { ExitIcon } from "./ExitIcon";
import { MatchChat } from "./MatchChat";
import type { ChatChannel } from "./Game";
import type { VoiceControl } from "../online/voice";
import { WinKumbara } from "./WinKumbara";
import { LobbyRulesLink } from "./LobbyRules";
import { SitFriendChoices, TableLobby } from "./Lobby";
import { AUTO_NEXT_SECONDS } from "./Game";
import { shortLeft } from "./timeLeft";
import { stopJingle } from "../jingles";

const ME = 0;
const SAVE_KEY = "wordokey.pisti";
const STAKE_KEY = "wordokey.pistiStake";
const INTRO_KEY = "wordokey.pistiIntroHide";
/** Pişti dağıtımında iki kâğıt arası (ms): kâğıtlar teker teker iner. */
const PISTI_DEAL_STEP = 170;
/** Dağıtım sesi: her kâğıt inerken, hamlede kâğıdı masaya bırakınca çıkan sesin aynısı. */
const dealDropSound = (count: number, stepMs: number, landMs: number) => {
  for (let i = 0; i < count; i++) setTimeout(() => tileSound("discard"), i * stepMs + landMs);
};
/** Bilgisayarın düşünme süresi (ms); test için localStorage'dan kısaltılabilir. */
const botMs = () => { try { const v = localStorage.getItem("wordokey.botThinkMs"); if (v !== null) return Math.min(1200, Number(v)); } catch { /* yok */ } return 1200; };

interface Saved { state: PState; entry: number; prize: number; settled?: boolean; payout?: number }
const read = <T,>(k: string): T | null => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : null; } catch { return null; } };
const write = (k: string, v: unknown) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* yok */ } };
const loadSaved = (): Saved | null => { const s = read<Saved>(SAVE_KEY); return s?.state?.v === VERSION ? s : null; };

/** Çevrimiçi masa: görünüm sunucudan gelir (kendi koltuğumuz 0), hamle sunucuya gider. */
export interface PistiOnline {
  view: PistiView | null;
  hand: Card[];
  deadline: number | null;
  entry: number;
  prize: number;
  payout?: number;
  send: (cardId: number) => Promise<unknown>;
  timeout: () => Promise<unknown>;
  leave: () => void;
  done: () => void;
  again?: () => void;
  chat?: ChatChannel;
  voice?: VoiceControl;
}

const SUIT_SYM: Record<Card["s"], string> = { S: "♠", H: "♥", D: "♦", C: "♣" };
const RANK: Record<number, string> = { 1: "A", 11: "J", 12: "Q", 13: "K" };
const rankText = (r: number) => RANK[r] ?? String(r);
const red = (c: Card) => c.s === "H" || c.s === "D";

/** Kâğıt yüzü resmi: public/cards/<takım><değer>.webp (CC0 kamu malı klasik deste, bkz. public/cards/LISANS.txt). */
const cardImg = (c: Card) => `${import.meta.env.BASE_URL}cards/${c.s}${c.r}.webp`;
/** Bütün yüzleri önceden yükler: masada kâğıt açılırken boş görünmesin. */
let preloaded = false;
export function preloadCards() {
  if (preloaded || typeof Image === "undefined") return;
  preloaded = true;
  for (const s of ["S", "H", "D", "C"] as const) for (let r = 1; r <= 13; r++) { const i = new Image(); i.src = cardImg({ id: 0, s, r }); }
}

/** Kâğıt: yüzü klasik deste resmi, arkası oyunun özgün çizimi. */
export function PlayingCard({ card, back, className = "", style, onPointerDown, onClick }: { card?: Card; back?: boolean; className?: string; style?: CSSProperties; onPointerDown?: (e: React.PointerEvent) => void; onClick?: () => void }) {
  if (back || !card) return <span className={`pc pc-back ${className}`} style={style} aria-hidden><span className="pc-back-in"><b>W</b></span></span>;
  const label = `${rankText(card.r)}${SUIT_SYM[card.s]}`;
  return (
    <span className={`pc pc-img ${red(card) ? "red" : "black"} ${className}`} style={{ ...style, backgroundImage: `url(${cardImg(card)})` }} role="img" aria-label={label} data-card={card.id}
      onPointerDown={onPointerDown} onClick={onClick} />
  );
}

interface Flash { key: number; card: Card; toMe: boolean; pisti: 0 | 10 | 20; took: number }

export function Pisti({ settings, onBack, onShop, online, onOnline }: { settings: Settings; onBack: () => void; onShop: () => void;
  online?: PistiOnline; onOnline?: (kind: "public" | "create", table: TableConfig) => void }) {
  const bank = useWallet();
  const [forfeited] = useState(() => {
    if (online) return false;
    const s = loadSaved();
    if (s && s.state.phase !== "over") { recordMatch(`pisti:${s.state.seed}`, false); write(SAVE_KEY, null); return true; }
    return false;
  });
  const [localSaved, setSaved] = useState<Saved | null>(() => (online ? null : loadSaved()));
  const STAKES = matchStakes("pisti");
  const [entry, setEntry] = useState(() => { const r = read<number>(STAKE_KEY); return STAKES.some((x) => x.entry === r) ? r! : STAKES[0].entry; });
  const [intro, setIntro] = useState(false) /* sohbetli masa: ilk girişte nasıl oynanır yerine sohbet kuralları kartı (Menu) */;
  const [introHide, setIntroHide] = useState(false);
  const [sitWait, setSitWait] = useState(false);
  const [friendWait, setFriendWait] = useState(false);
  const [leaveAsk, setLeaveAsk] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const name = settings.name || t("defaultName");
  useEffect(() => { preloadCards(); }, []);
  const sound = settings.sound !== false;

  // Görünüm: çevrimiçi sunucudan, cihazda durumdan
  const view: PistiView | null = online ? online.view : localSaved ? pistiView(localSaved.state) : null;
  const hand: Card[] = online ? online.hand : localSaved?.state.players[ME].hand ?? [];
  const entryNow = online ? online.entry : localSaved?.entry ?? entry;
  const prizeNow = online ? online.prize : localSaved?.prize ?? entry * 2;
  const settled = online ? view?.phase === "over" : !!localSaved?.settled;
  const payoutNow = online ? online.payout : localSaved?.payout;

  const save = (s: Saved | null) => { if (online) return; setSaved(s); write(SAVE_KEY, s); };
  const forfeit = (s: Saved | null) => { if (online) return; if (s && s.state.phase !== "over") recordMatch(`pisti:${s.state.seed}`, false); write(SAVE_KEY, null); };
  const savedRef = useRef(localSaved);
  savedRef.current = localSaved;
  const viewRef = useRef(view);
  viewRef.current = view;
  useEffect(() => () => { const s = savedRef.current; if (s && s.state.phase !== "over") forfeit(s); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => stopJingle(), []);
  useEffect(() => {
    const onHwBack = () => { const v = viewRef.current; if (v && v.phase !== "over") setLeaveAsk(true); else exit(); };
    window.addEventListener(BACK_EVENT, onHwBack);
    return () => window.removeEventListener(BACK_EVENT, onHwBack);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!msg) return;
    const id = setTimeout(() => setMsg(null), 2800);
    return () => clearTimeout(id);
  }, [msg]);

  const exit = () => {
    if (online) { if (viewRef.current && viewRef.current.phase !== "over") online.leave(); else online.done(); return; }
    save(null);
    onBack();
  };
  /** friend: arkadaşla oynanan 2 kişilik özel oda. */
  const start = (e = entry, friend = false) => {
    if (online) { online.again?.(); return; }
    const tb = onOnline ? matchTable("pisti", e, friend) : undefined;
    if (onOnline && tb) { onOnline(friend ? "create" : "public", tb); return; }
    const stake = STAKES.find((x) => x.entry === e) ?? STAKES[0];
    if (!wallet.spend(stake.entry, "masa-giris", "pisti")) { setMsg(t("ctNeedChips", { need: stake.entry.toLocaleString() })); return; }
    const pool = botNames().slice().sort(() => Math.random() - 0.5);
    const state = newPisti([name, pool[0]], [false, true], Date.now() % 1_000_000);
    setSelected(null);
    setFlash(null);
    stopJingle();
    save({ state, entry: stake.entry, prize: stake.entry * 2 });
  };

  // Oyun bitince ödeme (cihazda): kazanana ödül, berabere biterse giriş iadesi
  useEffect(() => {
    if (online || !localSaved || localSaved.settled || localSaved.state.phase !== "over") return;
    const w = localSaved.state.winner;
    const amount = w === ME ? localSaved.prize : w === null ? localSaved.entry : 0;
    if (amount > 0) wallet.add(amount, w === ME ? "masa-odul" : "iade", "pisti");
    if (w !== null && w !== undefined) recordMatch(`pisti:${localSaved.state.seed}`, w === ME, w === ME ? amount : 0);
    save({ ...localSaved, settled: true, payout: amount });
  }, [localSaved]); // eslint-disable-line react-hooks/exhaustive-deps

  // Son hamle: kâğıt ortadakileri aldıysa kısa süre ortada görünür, sonra alanın tarafına süpürülür; Pişti yazısı
  const [flash, setFlash] = useState<Flash | null>(null);
  const lastKey = view?.last ? view.turns : null;
  const seenTurn = useRef<number | null>(view?.turns ?? null);
  useEffect(() => {
    if (!view || lastKey === null || seenTurn.current === lastKey) { seenTurn.current = lastKey; return; }
    seenTurn.current = lastKey;
    const l = view.last!;
    if (sound) tileSound(l.took ? "open" : "discard");
    if (!l.took) return;
    if (l.pisti && sound) pop();
    setFlash({ key: lastKey, card: l.card, toMe: l.seat === ME, pisti: l.pisti, took: l.took });
    const id = setTimeout(() => setFlash((f) => (f?.key === lastKey ? null : f)), l.pisti ? 1900 : 1100);
    return () => clearTimeout(id);
  }, [lastKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Bilgisayarın sırası (cihazda)
  const state = localSaved?.state;
  useEffect(() => {
    if (online || !localSaved || !state || state.phase === "over" || state.current === ME) return;
    // Yeni dağıtılan elde bilgisayar, kâğıtlar masaya inene kadar bekler
    const fresh = state.players.every((p) => p.hand.length === 4) && !(typeof navigator !== "undefined" && navigator.webdriver);
    const dealWait = fresh ? (state.turns === 0 ? 12 : 8) * PISTI_DEAL_STEP + 420 : 0;
    const id = setTimeout(() => save({ ...localSaved, state: botStep(state) }), botMs() + dealWait + (state.last?.took ? 700 : 0));
    return () => clearTimeout(id);
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  // Hamle süresi: 38 sn; dolarsa kâğıt otomatik atılır
  const myTurn = !!view && view.phase !== "over" && view.current === ME;
  const turnKey = myTurn ? view!.turns : null;
  const [deadline, setDeadline] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setDeadline(turnKey === null ? null : online ? online.deadline : Date.now() + MATCH_TURN_SECONDS * 1000);
    setNow(Date.now());
  }, [turnKey, online?.deadline]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (deadline === null) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [deadline]);
  const claimed = useRef<number | null>(null);
  useEffect(() => {
    if (deadline === null || !view) return;
    if (online) {
      if (now < deadline + 1700 || claimed.current === deadline) return;
      claimed.current = deadline;
      setMsg(t("ctTimeUp"));
      online.timeout().catch(() => { claimed.current = null; });
      return;
    }
    if (now < deadline || !localSaved || localSaved.state.current !== ME || localSaved.state.phase === "over") return;
    setDeadline(null);
    setSelected(null);
    setMsg(t("ctTimeUp"));
    save({ ...localSaved, state: botStep(localSaved.state) });
  }, [now, deadline]); // eslint-disable-line react-hooks/exhaustive-deps
  const secondsLeft = deadline === null ? null : Math.max(0, Math.ceil((deadline - now) / 1000));
  const timeFrac = deadline === null ? null : Math.min(1, Math.max(0, (deadline - now) / (MATCH_TURN_SECONDS * 1000)));

  /** Kâğıt atma. */
  const play = (id: number) => {
    if (!myTurn || !view) return;
    setSelected(null);
    if (online) {
      online.send(id).catch((e: { details?: { code?: string } }) => {
        const code = e?.details?.code ?? "";
        setMsg(code.startsWith("ct_") ? tk(`ctErr_${code.slice(3)}`) : t("err.network" as StringKey));
      });
      return;
    }
    try {
      save({ ...localSaved!, state: playCard(localSaved!.state, id) });
    } catch (e) {
      setMsg(tk(`ctErr_${(e as Error).message}`));
    }
  };

  // Sürükleme: kâğıt parmağı izler; ortaya (masaya) yeterince yaklaşınca bırakıldığı an atılır
  const [drag, setDrag] = useState<{ id: number; x: number; y: number; sx: number; sy: number; w: number; h: number; ok: boolean } | null>(null);
  const dragRef = useRef(drag);
  dragRef.current = drag;
  const suppress = useRef(false);
  const pileRef = useRef<HTMLDivElement>(null);
  const reach = (x: number, y: number, sy: number, h: number) => {
    const r = pileRef.current?.getBoundingClientRect();
    const inPile = !!r && x > r.left - 40 && x < r.right + 40 && y > r.top - 40 && y < r.bottom + 30;
    return inPile || sy - y > h * 0.9;
  };
  const startDrag = (e: React.PointerEvent, c: Card) => {
    if (!myTurn || (e.pointerType === "mouse" && e.button !== 0)) return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const d0 = { id: c.id, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, w: r.width, h: r.height, ok: false };
    let active = false;
    const move = (ev: PointerEvent) => {
      if (!active && Math.hypot(ev.clientX - d0.sx, ev.clientY - d0.sy) < 8) return;
      active = true;
      setDrag({ ...d0, x: ev.clientX, y: ev.clientY, ok: reach(ev.clientX, ev.clientY, d0.sy, d0.h) });
    };
    const end = (ok: boolean) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      const d = dragRef.current;
      setDrag(null);
      if (!active) return;
      suppress.current = true;
      setTimeout(() => (suppress.current = false), 120);
      if (ok && d?.ok) play(d.id);
    };
    const up = () => end(true);
    const cancel = () => end(false);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
  };
  const onCardTap = (id: number) => {
    if (suppress.current || !myTurn) return;
    if (selected === id) play(id);
    else setSelected(id);
  };

  // Ortadaki kâğıtlar: kapalılar biraz kaymış sırt, açıklar hafif dönük yığın (son 5'i görünür)
  const pileShown = useMemo(() => (view ? view.pile.slice(-5) : []), [view]);
  // Dağıtım: masaya oturunca ve her yeni elde kâğıtlar desteden teker teker, sesli iner (Word Okey'deki gibi).
  // Sıra: rakip ve ben birer birer (4 + 4); ilk elde ardından yerdeki 4 kâğıt (3 kapalı + 1 açık).
  const freshDeal = !!view && view.phase !== "over" && hand.length === 4 && view.players[1].handCount === 4;
  const firstDeal = freshDeal && view!.turns === 0;
  const dealing = useDealAnimation(freshDeal ? `pisti:${localSaved?.state.seed ?? "on"}:${view!.deckCount}` : null, firstDeal ? 12 : 8, sound,
    { stepMs: PISTI_DEAL_STEP, tileMs: 420, play: dealDropSound });
  const rot = (id: number) => (((id * 37) % 15) - 7);

  if (online && !view) return <div className="page"><p className="muted">{t("connecting")}</p></div>;
  if (!view && sitWait) {
    return <TableLobby name={name} entry={entry} prize={entry * 2} className="pisti-lobby" players={2} friends={false} onStart={() => { setSitWait(false); start(entry); }} onLeave={() => setSitWait(false)} />;
  }
  if (!view && friendWait) {
    return <TableLobby name={name} entry={entry} prize={entry * 2} className="pisti-lobby" players={2} friends onStart={() => { setFriendWait(false); start(entry, true); }} onLeave={() => setFriendWait(false)} />;
  }
  if (!view) {
    return (
      <div className="lobby ozel-lobby duel-lobby ct-lobby pisti-lobby">
        <div className="lobby-felt">
          <button type="button" className="leave-round" onClick={onBack}>{t("leaveTableShort")}</button>
          <div className="seat-top room-seat"><span className="pisti-logo" aria-hidden>🂡</span> {t("pistiTitle")} · {t("ctTwoPlayers")}</div>
          <div className="lobby-me"><Avatar name={name} seat={0} size="md" /><span>{name}</span></div>
          <div className="lobby-panel">
            <div className="lobby-info">
              <div className="room-tag">💬 {t("sosyeteChat")}</div>
              <div className={`room-stake ozel-stake${STAKES.length === 1 ? " single" : ""}`} role="radiogroup" aria-label={t("entry")}>
                {STAKES.map((x) => (
                  <button key={x.entry} type="button" role="radio" aria-checked={entry === x.entry} className={entry === x.entry ? "on" : ""} onClick={() => { setEntry(x.entry); write(STAKE_KEY, x.entry); }}>
                    <span><Chips amount={x.entry} /></span>
                    <span className="room-stake-arrow">→ <Chips amount={x.entry * 2} /></span>
                  </button>
                ))}
              </div>
              <SitFriendChoices onSit={() => (onOnline || wallet.snapshot.balance < entry ? start() : (setMsg(null), setSitWait(true)))} onFriend={() => (onOnline ? start(entry, true) : setFriendWait(true))} note={t("sosyeteFriendNote")} />
              <LobbyRulesLink onOpen={() => setIntro(true)} />
              {forfeited && !msg && <p className="duel-soon ct-forfeit">⚠️ {t("pistiForfeited")}</p>}
              {msg && <p className="duel-soon">{msg} <button type="button" className="link" onClick={onShop}>{t("shop")}</button></p>}
            </div>
          </div>
        </div>
        {intro && (
          <div className="modal-bg duel-intro-bg" onClick={() => setIntro(false)}>
            <div className="modal duel-intro pisti-intro" role="dialog" aria-label={t("pistiTitle")} onClick={(e) => e.stopPropagation()}>
              <h3>🂡 {t("pistiIntroTitle")}</h3>
              {t("pistiIntroText").split("\n").map((line, i) => <p key={i}>{line}</p>)}
              <label className="duel-intro-hide"><input type="checkbox" checked={introHide} onChange={(e) => setIntroHide(e.target.checked)} /> {t("duelIntroHide")}</label>
              <div className="modal-actions"><button type="button" className="primary duel-intro-ok" onClick={() => { if (introHide) write(INTRO_KEY, "1"); setIntro(false); }}>{t("duelIntroOk")}</button></div>
            </div>
          </div>
        )}
      </div>
    );
  }

  const opp = view.players[1];
  const me = view.players[ME];
  const over = view.phase === "over";
  const top = view.pile[view.pile.length - 1];
  const tc = timeFrac === null ? undefined : timeFrac > 0.5 ? "var(--timer-green)" : timeFrac > 0.2 ? "var(--timer-yellow)" : "var(--timer-red)";
  const hint = over ? "" : myTurn ? t("pistiHint") : t("pistiHintOther", { name: opp.name });
  const dragging = drag ? hand.find((c) => c.id === drag.id) : undefined;

  return (
    <div className="ct-game pisti-game">
      <div className="ct-top seat-up pisti-top">
        <span className="ct-title"><span className="pisti-logo" aria-hidden>🂡</span> <span className="ct-title-text">{t("pistiTitle")}</span>
          <span className="table-kumbara tier-kumbara" style={kumbaraBorder(myRate().rate)} aria-label={`${t("kumbara")} ${formatChips(bank.balance)}`}><KumbaraIcon size="1.5em" /><b>{formatChips(bank.balance)}</b></span></span>
        <div className={`pisti-seat pisti-opp ${view.current === 1 && !over ? "turn" : ""} ${dealing ? "dealing" : ""}`}>
          <Avatar name={opp.name} seat={1} size="sm" />
          <span className="pisti-seat-name">{opp.name}</span>
          <span className="pisti-opp-hand" aria-label={`${opp.handCount}`}>{Array.from({ length: opp.handCount }, (_, k) => <PlayingCard key={k} back className="mini" style={dealing ? dealStyle(2 * k, PISTI_DEAL_STEP) : undefined} />)}</span>
        </div>
        <MatchChat room="pisti" chat={online?.chat} voice={online?.voice} names={view.players.map((p) => p.name)} sound={sound} onNote={setMsg} />
        <button type="button" className="ct-leave exit-square" onClick={() => (over ? exit() : setLeaveAsk(true))} aria-label={t("exitShort")} title={t("exitShort")}><ExitIcon /></button>
      </div>

      <div className="pisti-table">
        {/* Sol: sayılar (rakip üstte, ben altta) */}
        <div className="pisti-scores" aria-live="polite">
          <div className="pisti-score opp"><span>{opp.name}</span><b>{opp.total}</b><small>{t("pistiCards")}: {opp.cards}{opp.pisti ? ` · ${t("pistiPistiCol")} ${opp.pisti}` : ""}</small></div>
          <div className="pisti-score me"><span>{me.name}</span><b>{me.total}</b><small>{t("pistiCards")}: {me.cards}{me.pisti ? ` · ${t("pistiPistiCol")} ${me.pisti}` : ""}</small></div>
        </div>
        {/* Orta: yığın (kâğıt buraya bırakılır) */}
        <div ref={pileRef} className={`pisti-pile ${drag?.ok ? "drop-over" : ""} ${myTurn ? "ready" : ""} ${dealing && view.turns === 0 ? "dealing" : ""}`} data-drop="pile">
          {Array.from({ length: view.closed }, (_, k) => <PlayingCard key={`c${k}`} back className="pile-closed" style={{ transform: `translate(${(k - 1) * 6}px, ${(k - 1) * 4}px) rotate(${(k - 1) * 8}deg)`, ...(dealing ? dealStyle(8 + k, PISTI_DEAL_STEP) : {}) }} />)}
          {pileShown.map((c, k) => (
            <PlayingCard key={c.id} card={c} className={`pile-card ${k === pileShown.length - 1 ? `top ${view.last?.card.id === c.id ? (view.last.seat === ME ? "from-me" : "from-opp") : ""}` : ""}`}
              style={{ transform: `rotate(${rot(c.id)}deg)`, ...(dealing ? dealStyle(8 + view.closed + k, PISTI_DEAL_STEP) : {}) }} />
          ))}
          {flash && (
            <span key={flash.key} className={`pisti-sweep ${flash.toMe ? "to-me" : "to-opp"}`} aria-hidden>
              <PlayingCard card={flash.card} />
            </span>
          )}
          {flash?.pisti ? <span key={`p${flash.key}`} className={`pisti-banner ${flash.pisti === 20 ? "jack" : ""}`} role="status">{t(flash.pisti === 20 ? "pistiJPisti" : "pistiPisti")}</span> : null}
          {!top && !view.closed && !flash && <span className="pisti-pile-empty" aria-hidden />}
        </div>
        {/* Sağ: deste */}
        <div className="pisti-deck" aria-label={`${t("pistiDeck")} ${view.deckCount}`}>
          {view.deckCount > 0 ? <PlayingCard back /> : <span className="pisti-pile-empty small" />}
          <b>{view.deckCount}</b>
          <small>{t("pistiDeck")}</small>
        </div>
      </div>

      <p className="ct-hint pisti-hint">{hint}</p>
      <div className={`pisti-hand-row ${myTurn ? "turn" : ""} ${timeFrac !== null ? "timed" : ""} ${dealing ? "dealing" : ""}`} style={tc ? ({ "--tc": tc } as CSSProperties) : undefined}>
        <span className="pisti-me"><Avatar name={me.name} seat={0} size="sm" /></span>
        <div className="pisti-hand">
          {hand.map((c, i) => (
            <PlayingCard key={c.id} card={c} style={dealing ? dealStyle(2 * i + 1, PISTI_DEAL_STEP) : undefined}
              className={`hand-card ${selected === c.id ? "selected" : ""} ${drag?.id === c.id ? "dragged" : ""} ${myTurn && top && takes(view.pile, c) ? "can-take" : ""}`}
              onPointerDown={(e) => startDrag(e, c)} onClick={() => onCardTap(c.id)} />
          ))}
        </div>
        {secondsLeft !== null && timeFrac !== null && (
          <span className={`timer-badge pisti-timer ${secondsLeft <= 10 ? "urgent" : ""}`} style={{ background: tc }} role="timer" aria-label={t("ctTimer", { n: secondsLeft })}>⏱ {shortLeft(secondsLeft)}</span>
        )}
      </div>

      {msg && <div className="ct-msg" role="status" onClick={() => setMsg(null)}>{msg}</div>}
      {drag && dragging && (
        <div className={`pisti-ghost ${drag.ok ? "ok" : ""}`} style={{ left: drag.x, top: drag.y, width: drag.w, height: drag.h }} aria-hidden>
          <PlayingCard card={dragging} />
        </div>
      )}

      {leaveAsk && (
        <div className="modal-bg" onClick={() => setLeaveAsk(false)}>
          <div className="modal quit-modal" role="alertdialog" onClick={(e) => e.stopPropagation()}>
            <h3>🚪 {t("ctLeaveTitle")}</h3>
            <p>{t("ctLeaveAsk", { n: entryNow.toLocaleString() })}</p>
            <div className="modal-actions">
              <button type="button" className="danger" onClick={() => { setLeaveAsk(false); forfeit(localSaved); exit(); }}>{t("ctLeaveYes")}</button>
              <button type="button" onClick={() => setLeaveAsk(false)}>{t("ctLeaveLater")}</button>
            </div>
          </div>
        </div>
      )}
      {over && <PistiOver view={view} entry={entryNow} prize={prizeNow} settled={settled} payout={payoutNow} sound={sound} vibration={settings.vibration !== false}
        again={!online || online.again ? () => start(entryNow) : undefined} onMenu={exit} seed={view.turns + (localSaved?.state.seed ?? 0)} />}
    </div>
  );
}

/** Sonuç penceresi: sayı dökümü, kazanan, çip; 9 sn sonra aynı girişle yeni oyun. */
function PistiOver({ view, entry, prize, settled, payout, sound, vibration, again, onMenu, seed }: { view: PistiView; entry: number; prize: number; settled: boolean; payout?: number; sound: boolean; vibration: boolean; again?: () => void; onMenu: () => void; seed: number }) {
  const w = view.winner;
  const [left, setLeft] = useState<number | null>(again ? AUTO_NEXT_SECONDS : null);
  const againRef = useRef(again);
  againRef.current = again;
  useEffect(() => {
    if (!againRef.current) return;
    let n = AUTO_NEXT_SECONDS;
    const id = window.setInterval(() => {
      n -= 1;
      setLeft(n);
      if (n <= 0) { window.clearInterval(id); againRef.current?.(); }
    }, 1000);
    return () => window.clearInterval(id);
  }, [seed]);
  const rows: [string, (p: PistiView["players"][number]) => number][] = [
    [t("pistiCards"), (p) => p.cards],
    [t("pistiPoints"), (p) => p.points],
    [t("pistiPistiCol"), (p) => p.pisti],
    [t("pistiMost"), (p) => p.most],
  ];
  return (
    <div className="modal-bg">
      <div className="modal ct-over pisti-over" role="dialog">
        <div className="pisti-over-head">
          {w === ME && settled && (payout ?? prize) > 0 ? <WinKumbara prize={payout ?? prize} from=".pisti-opp" sound={sound} vibration={vibration} />
            : <h3>{w === ME ? `🎉 ${t("pistiWin")}` : w === null ? `🤝 ${t("ctDrawn")}` : t("pistiLost", { name: view.players[w].name })}</h3>}
          {w !== ME && <p>{w === null ? <>{t("ctRefund")} <Chips amount={entry} /></> : t("ctLostChips", { n: entry.toLocaleString() })}</p>}
        </div>
        <table className="pisti-result">
          <thead><tr><th /><th>{view.players[0].name}</th><th>{view.players[1].name}</th></tr></thead>
          <tbody>
            {rows.map(([label, f]) => <tr key={label}><td>{label}</td><td>{f(view.players[0])}</td><td>{f(view.players[1])}</td></tr>)}
            <tr className="total"><td>{t("pistiTotal")}</td><td>{view.players[0].total}</td><td>{view.players[1].total}</td></tr>
          </tbody>
        </table>
        <div className="modal-actions">
          {again && <button type="button" className="primary ct-again" onClick={again}>{t("ctAgain")}{left !== null && left > 0 ? ` · ${left}` : ""}</button>}
          <button type="button" className="ct-menu" onClick={onMenu}>{t("ctMenu")}</button>
        </div>
        {left !== null && left > 0 && <p className="muted small next-auto">{t("autoNextIn", { n: left })}</p>}
      </div>
    </div>
  );
}
