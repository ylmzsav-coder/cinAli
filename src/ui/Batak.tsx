/**
 * Batak ekranı (ihaleli, 4 kişi): masa seçimi (tek masa), oyun masası, el sonu ve oyun sonu pencereleri.
 * Sunucu açıkken (CLOUD) masa çevrimiçidir; değilse cihazda üç bilgisayara karşı oynanır. Kâğıt Pişti'deki gibi parmakla ortaya sürüklenip bırakılarak
 * ya da dokununca kalkar, bir daha dokununca atılarak oynanır;
 * kurala uymayan kâğıtlar soluk görünür. Oyun bitmeden masadan çıkılırsa yenilgi sayılır.
 * Kâğıt yüzleri Pişti'deki kamu malı (CC0) klasik destedir (public/cards).
 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { BACK_EVENT } from "../backButton";
import { botStep, canPass, newBatak, chooseTrump, HAND, legalFrom, minBid, nextHand, placeBid, playCard, ROUNDS, SUITS, VERSION, type BState, type Card, type Play, type Suit } from "../batak/engine";
import { batakFrame, batakView, type BatakView } from "../batak/view";
import { BATAK_STAKES, MATCH_TURN_SECONDS } from "../economy/config";
import { wallet } from "../economy/wallet";
import { useWallet } from "../economy/useWallet";
import { formatChips, kumbaraBorder, matchTable, type TableConfig } from "../economy/tables";
import { myRate, recordMatch } from "../stats";
import { botNames, errorText, t, tk } from "../i18n";
import { tileSound, pop } from "../feedback";
import { dealStyle, useDealAnimation } from "./deal";
import type { Settings } from "../storage";
import { Avatar } from "./Profile";
import { Chips } from "./Chips";
import { KumbaraIcon } from "./Kumbara";
import { ExitIcon } from "./ExitIcon";
import { MatchChat } from "./MatchChat";
import type { ChatChannel } from "./Game";
import { WinKumbara } from "./WinKumbara";
import { LobbyRulesLink } from "./LobbyRules";
import { SitFriendChoices, TableLobby } from "./Lobby";
import { AUTO_NEXT_SECONDS } from "./Game";
import { shortLeft } from "./timeLeft";
import { stopJingle } from "../jingles";
import { PlayingCard, preloadCards } from "./Pisti";

const ME = 0;
const SAVE_KEY = "wordokey.batak";
const INTRO_KEY = "wordokey.batakIntroHide";
const DEAL_STEP = 45;
/** Bilgisayarın düşünme süresi (ms); test için localStorage'dan kısaltılabilir. */
const botMs = () => { try { const v = localStorage.getItem("wordokey.botThinkMs"); if (v !== null) return Math.min(900, Number(v)); } catch { /* yok */ } return 900; };
/** Biten el: kâğıtlar önce ortada durur (kazanan kâğıt parlar), sonra eli alan oyuncuya uçar; toplam TRICK_SHOW_MS
 *  (kim aldığı belli olsun; kullanıcının isteği, 02.01.2027; önce 1,1 sn sonra birden kayboluyordu). */
const TRICK_HOLD_MS = 900, TRICK_FLY_MS = 650, TRICK_SHOW_MS = 2000;
/** El sonu penceresi kendiliğinden bu kadar sonra kapanır (sn). */
const HAND_END_SECONDS = 6;
/** Çevrimiçi masada art arda atılan iki kâğıt arası (ms): sunucuda bilgisayarlar bir anda oynar, ekranda tek tek görünür. */
const REPLAY_MS = 650;

export const SUIT_SYM: Record<Suit, string> = { S: "♠", H: "♥", D: "♦", C: "♣" };
const redSuit = (s: Suit) => s === "H" || s === "D";
/** Koltukların masadaki yeri: 0 ben (alt), 1 sağ, 2 üst, 3 sol (oyun sağa doğru döner). */
const POS = ["bottom", "right", "top", "left"] as const;

interface Saved { state: BState; entry: number; prize: number; settled?: boolean; payout?: number }
const read = <T,>(k: string): T | null => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : null; } catch { return null; } };
const write = (k: string, v: unknown) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* yok */ } };
const loadSaved = (): Saved | null => { const s = read<Saved>(SAVE_KEY); return s?.state?.v === VERSION ? s : null; };

export type BatakAction = { type: "bid"; n: number } | { type: "trump"; suit: Suit } | { type: "play"; cardId: number };
/** Çevrimiçi masa: görünüm sunucudan gelir (kendi koltuğumuz 0), hamle sunucuya gider. */
export interface BatakOnline {
  id: string;
  view: BatakView;
  hand: Card[];
  deadline: number | null;
  entry: number;
  prize: number;
  payout?: number;
  send: (action: BatakAction) => Promise<unknown>;
  /** Yalnızca masada tek gerçek oyuncu varken: el sonunda beklemeden sonraki el */
  nextHand?: () => Promise<unknown>;
  leave: () => void;
  done: () => void;
  again?: () => void;
  chat?: ChatChannel;
}

/**
 * Çevrimiçi masada sunucudan bir kerede gelen kâğıtları sırayla gösterir: görünümün o anki karesi ve
 * her şey gösterildi mi (live). Masaya geri dönünce (elin ortasında) eski kâğıtlar yeniden oynatılmaz.
 */
function useReplay(raw: BatakView | null, on: boolean, hold: boolean): { view: BatakView | null; live: boolean } {
  const total = raw?.log.length ?? 0, round = raw?.round ?? 0;
  const [pos, setPos] = useState(() => ({ round, n: total >= 4 ? total : 0 }));
  const lastAt = useRef(0);
  const n = !on ? total : pos.round === round ? Math.min(pos.n, total) : 0;
  useEffect(() => {
    if (!on || !raw || n >= total || hold) return;
    // Kendi attığımız kâğıt beklemeden görünür; biten el süpürülene kadar beklenir
    const gap = n > 0 && n % 4 === 0 ? TRICK_SHOW_MS + 60 : raw.log[n].seat === ME ? 0 : REPLAY_MS;
    const id = setTimeout(() => { lastAt.current = Date.now(); setPos({ round, n: n + 1 }); }, Math.max(0, lastAt.current + gap - Date.now()));
    return () => clearTimeout(id);
  }, [on, round, n, total, hold]); // eslint-disable-line react-hooks/exhaustive-deps
  return { view: raw && batakFrame(raw, n), live: n >= total };
}

/** Ana menüdeki Batak düğmesinin kâğıtları: maça Papaz ve karo As. */
export function BatakHubIcon() {
  return <span className="pisti-hub-cards" aria-hidden><span>K♠</span><span className="red">A♦</span></span>;
}

export function Batak({ settings, onBack, onShop, online, onOnline }: { settings: Settings; onBack: () => void; onShop: () => void;
  online?: BatakOnline; onOnline?: (kind: "public" | "create", table: TableConfig) => void }) {
  const bank = useWallet();
  const [forfeited] = useState(() => {
    if (online) return false;
    const s = loadSaved();
    if (s && s.state.phase !== "over") { recordMatch(`batak:${s.state.seed}`, false); write(SAVE_KEY, null); return true; }
    return false;
  });
  const [saved, setSaved] = useState<Saved | null>(() => (online ? null : loadSaved()));
  const STAKE = BATAK_STAKES[0];
  const [intro, setIntro] = useState(false);
  const [introHide, setIntroHide] = useState(false);
  const [sitWait, setSitWait] = useState(false);
  const [friendWait, setFriendWait] = useState(false);
  const [leaveAsk, setLeaveAsk] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const name = settings.name || t("defaultName");
  const sound = settings.sound !== false;
  useEffect(() => { preloadCards(); }, []);

  const save = (s: Saved | null) => { if (online) return; setSaved(s); write(SAVE_KEY, s); };
  const forfeit = (s: Saved | null) => { if (online) return; if (s && s.state.phase !== "over") recordMatch(`batak:${s.state.seed}`, false); write(SAVE_KEY, null); };
  const savedRef = useRef(saved);
  savedRef.current = saved;
  // Görünüm: çevrimiçi sunucudan, cihazda durumdan
  const raw: BatakView | null = online ? online.view : saved ? batakView(saved.state) : null;
  const rawRef = useRef(raw);
  rawRef.current = raw;
  const onlineRef = useRef(online);
  onlineRef.current = online;
  useEffect(() => () => { const s = savedRef.current; if (s && s.state.phase !== "over") forfeit(s); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => stopJingle(), []);
  useEffect(() => {
    const onHwBack = () => { const v = rawRef.current; if (v && v.phase !== "over") setLeaveAsk(true); else exit(); };
    window.addEventListener(BACK_EVENT, onHwBack);
    return () => window.removeEventListener(BACK_EVENT, onHwBack);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!msg) return;
    const id = setTimeout(() => setMsg(null), 2800);
    return () => clearTimeout(id);
  }, [msg]);

  const exit = () => {
    const o = onlineRef.current;
    if (o) { if (rawRef.current && rawRef.current.phase !== "over") o.leave(); else o.done(); return; }
    save(null);
    onBack();
  };
  /** friendRoom: arkadaşlarla oynanan 4 kişilik özel oda (boş koltuklara bilgisayar oturur). */
  const start = (friendRoom = false) => {
    if (online) { online.again?.(); return; }
    const tb = onOnline ? matchTable("batak", STAKE.entry, friendRoom) : undefined;
    if (onOnline && tb) { onOnline(friendRoom ? "create" : "public", tb); return; }
    if (!wallet.spend(STAKE.entry, "masa-giris", "batak")) { setMsg(t("ctNeedChips", { need: STAKE.entry.toLocaleString() })); return; }
    const pool = botNames().slice().sort(() => Math.random() - 0.5);
    const state = newGame([name, pool[0], pool[1], pool[2]]);
    setSelected(null);
    stopJingle();
    save({ state, entry: STAKE.entry, prize: STAKE.prize });
  };

  // Oyun bitince ödeme: kazanana ödül, berabere biterse giriş iadesi
  useEffect(() => {
    if (online || !saved || saved.settled || saved.state.phase !== "over") return;
    const w = saved.state.winner;
    const amount = w === ME ? saved.prize : w === null ? saved.entry : 0;
    if (amount > 0) wallet.add(amount, w === ME ? "masa-odul" : "iade", "batak");
    if (w !== null && w !== undefined) recordMatch(`batak:${saved.state.seed}`, w === ME, w === ME ? amount : 0);
    save({ ...saved, settled: true, payout: amount });
  }, [saved]); // eslint-disable-line react-hooks/exhaustive-deps

  // Dağıtım: yeni elin başında (çevrimiçi masada bilgisayarlar o ana kadar ihale söylemiş olabilir)
  const freshDeal = !!raw && raw.log.length === 0 && (online ? raw.phase === "bid" && raw.players[ME].bid === null : raw.phase === "bid" && raw.players.every((p) => p.bid === null));
  const dealing = useDealAnimation(freshDeal ? `batak:${online ? online.id : saved!.state.seed}:${raw!.round}` : null, HAND, sound,
    { stepMs: DEAL_STEP, tileMs: 360 });
  const { view: state, live } = useReplay(raw, !!online, dealing);
  const hand: Card[] = online ? online.hand : saved?.state.players[ME].hand ?? [];
  // Biten el kısa süre ortada görünür (sonra alanın tarafına süpürülür)
  const [shownTrick, setShownTrick] = useState<{ key: number; plays: Play[]; winner: number } | null>(null);
  const seenTurn = useRef<number | null>(state?.turns ?? null);
  useEffect(() => {
    if (!state || seenTurn.current === state.turns) return;
    seenTurn.current = state.turns;
    setShownTrick(null);
    if (state.phase === "play" || state.phase === "handEnd" || state.phase === "over") {
      const done = state.trick.length === 0 && state.lastTrick && state.lastWinner !== null;
      if (sound) tileSound("discard");
      if (done) {
        const key = state.turns;
        setShownTrick({ key, plays: state.lastTrick!, winner: state.lastWinner! });
        if (state.lastWinner === ME && sound) pop();
        const id = setTimeout(() => setShownTrick((x) => (x?.key === key ? null : x)), TRICK_SHOW_MS);
        return () => clearTimeout(id);
      }
    }
  }, [state?.turns]); // eslint-disable-line react-hooks/exhaustive-deps

  // Biten elin kâğıtları eli alan oyuncunun yerine uçar
  useLayoutEffect(() => {
    const table = tableRef.current;
    if (!shownTrick || !table || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const to = table.closest(".batak-game")?.querySelector(`[data-seat="${shownTrick.winner}"]`)?.getBoundingClientRect();
    if (!to) return;
    const anims = [...table.querySelectorAll<HTMLElement>(".bk-played")].map((el) => {
      const r = el.getBoundingClientRect(), base = getComputedStyle(el).transform.replace("none", "");
      const dx = to.left + to.width / 2 - r.left - r.width / 2, dy = to.top + to.height / 2 - r.top - r.height / 2;
      return el.animate([{ transform: `translate(0, 0) ${base} scale(1)`, opacity: 1 }, { transform: `translate(${dx * 0.9}px, ${dy * 0.9}px) ${base} scale(0.5)`, opacity: 1, offset: 0.85 }, { transform: `translate(${dx}px, ${dy}px) ${base} scale(0.3)`, opacity: 0 }],
        { delay: TRICK_HOLD_MS, duration: TRICK_FLY_MS, easing: "ease-in-out", fill: "forwards" });
    });
    return () => anims.forEach((a) => a.cancel());
  }, [shownTrick?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  // Bilgisayarın sırası
  useEffect(() => {
    if (online || !saved || !state || state.phase === "over" || state.phase === "handEnd" || state.current === ME) return;
    const dealWait = dealing && !(typeof navigator !== "undefined" && navigator.webdriver) ? HAND * DEAL_STEP + 400 : 0;
    const trickWait = state.phase === "play" && state.trick.length === 0 && state.lastTrick ? TRICK_SHOW_MS : 0;
    const id = setTimeout(() => save({ ...saved, state: botStep(saved.state) }), botMs() + dealWait + trickWait);
    return () => clearTimeout(id);
  }, [saved, dealing]); // eslint-disable-line react-hooks/exhaustive-deps

  // Hamle süresi: 38 sn; dolarsa bilgisayar yerine oynar
  // Çevrimiçi: gönderilen hamlenin cevabı gelene kadar ikinci hamle yapılamaz
  const [sentTurn, setSentTurn] = useState<number | null>(null);
  const myTurn = !!state && live && (!online || sentTurn !== state.turns) && (state.phase === "bid" || state.phase === "trump" || state.phase === "play") && state.current === ME;
  const turnKey = myTurn ? state!.turns : null;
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
  useEffect(() => {
    if (deadline === null || now < deadline || !myTurn) return;
    // Çevrimiçi masada süreyi sunucu uygular (OnlineTable'daki süre bekçisi haber verir)
    if (online) { if (now >= deadline + 1500) { setDeadline(null); setSelected(null); setMsg(t("ctTimeUp")); } return; }
    if (!saved) return;
    setDeadline(null);
    setSelected(null);
    setMsg(t("ctTimeUp"));
    save({ ...saved, state: botStep(saved.state) });
  }, [now, deadline]); // eslint-disable-line react-hooks/exhaustive-deps
  const secondsLeft = deadline === null ? null : Math.max(0, Math.ceil((deadline - now) / 1000));
  const timeFrac = deadline === null ? null : Math.min(1, Math.max(0, (deadline - now) / (MATCH_TURN_SECONDS * 1000)));

  const act = (a: BatakAction) => {
    if (online) {
      const turn = state!.turns;
      setSentTurn(turn);
      online.send(a).catch((e: { details?: { code?: string } }) => {
        setSentTurn((x) => (x === turn ? null : x));
        const code = e?.details?.code ?? "";
        setMsg(code === "ct_noTile" || code === "notYourTurn" ? t("batakErr_notNow") : code.startsWith("ct_") ? tk(`batakErr_${code.slice(3)}`) : errorText(e));
      });
      return;
    }
    if (!saved) return;
    try {
      const s = saved.state;
      save({ ...saved, state: a.type === "bid" ? placeBid(s, a.n) : a.type === "trump" ? chooseTrump(s, a.suit) : playCard(s, a.cardId) });
    } catch (e) {
      setMsg(tk(`batakErr_${(e as Error).message}`));
    }
  };
  const goNextHand = () => {
    if (online) { online.nextHand?.().catch((e) => setMsg(errorText(e))); return; }
    if (saved?.state.phase === "handEnd") save({ ...saved, state: nextHand(saved.state) });
  };
  const legalIds = new Set(state && myTurn && state.phase === "play" ? legalFrom(state, hand).map((c) => c.id) : []);
  const onCardTap = (c: Card) => {
    if (!myTurn || !state || state.phase !== "play" || shownTrick) return;
    if (!legalIds.has(c.id)) { setMsg(t("batakErr_batakRule")); return; }
    if (suppress.current) return;
    if (selected === c.id) { setSelected(null); act({ type: "play", cardId: c.id }); }
    else setSelected(c.id);
  };

  // Sürükleme (Pişti'deki gibi): kâğıt parmağı izler; masanın ortasına yaklaşınca bırakıldığı an atılır
  const [drag, setDrag] = useState<{ id: number; x: number; y: number; sx: number; sy: number; w: number; h: number; ok: boolean } | null>(null);
  const dragRef = useRef(drag);
  dragRef.current = drag;
  const suppress = useRef(false);
  const tableRef = useRef<HTMLDivElement>(null);
  const reach = (x: number, y: number, sy: number, h: number) => {
    const r = tableRef.current?.getBoundingClientRect();
    const inMid = !!r && x > r.left + r.width * 0.2 && x < r.right - r.width * 0.2 && y > r.top + r.height * 0.15 && y < r.bottom + 10;
    return inMid || sy - y > h * 0.9;
  };
  const startDrag = (e: React.PointerEvent, c: Card) => {
    if (!myTurn || !state || state.phase !== "play" || shownTrick || (e.pointerType === "mouse" && e.button !== 0)) return;
    if (!legalIds.has(c.id)) return;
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
      if (ok && d?.ok) { setSelected(null); act({ type: "play", cardId: d.id }); }
    };
    const up = () => end(true);
    const cancel = () => end(false);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
  };

  if (!state && (sitWait || friendWait)) {
    const f = friendWait;
    return <TableLobby name={name} entry={STAKE.entry} prize={STAKE.prize} className="pisti-lobby batak-lobby" players={4} friends={f}
      onStart={() => { setSitWait(false); setFriendWait(false); start(); }} onLeave={() => { setSitWait(false); setFriendWait(false); }} />;
  }
  if (!state) {
    return (
      <div className="lobby ozel-lobby duel-lobby ct-lobby pisti-lobby batak-lobby">
        <div className="lobby-felt">
          <button type="button" className="leave-round" onClick={onBack}>{t("leaveTableShort")}</button>
          <div className="seat-top room-seat"><BatakHubIcon /> {t("batakTitle")} · {t("batakFourPlayers")}</div>
          <div className="lobby-me"><Avatar name={name} seat={0} size="md" /><span>{name}</span></div>
          <div className="lobby-panel">
            <div className="lobby-info">
              <div className="room-tag">💬 {t("sosyeteChat")}</div>
              <div className="room-stake ozel-stake single" role="radiogroup" aria-label={t("entry")}>
                <button type="button" role="radio" aria-checked className="on">
                  <span><Chips amount={STAKE.entry} /></span>
                  <span className="room-stake-arrow">→ <Chips amount={STAKE.prize} /></span>
                </button>
              </div>
              <SitFriendChoices onSit={() => (onOnline || wallet.snapshot.balance < STAKE.entry ? start() : (setMsg(null), setSitWait(true)))} onFriend={() => (onOnline ? start(true) : setFriendWait(true))} note={t("sosyeteFriendNote")} />
              <LobbyRulesLink onOpen={() => setIntro(true)} />
              {forfeited && !msg && <p className="duel-soon ct-forfeit">⚠️ {t("batakForfeited")}</p>}
              {msg && <p className="duel-soon">{msg} <button type="button" className="link" onClick={onShop}>{t("shop")}</button></p>}
            </div>
          </div>
        </div>
        {intro && (
          <div className="modal-bg duel-intro-bg" onClick={() => setIntro(false)}>
            <div className="modal duel-intro pisti-intro batak-intro" role="dialog" aria-label={t("batakTitle")} onClick={(e) => e.stopPropagation()}>
              <h3>♠ {t("batakIntroTitle")}</h3>
              {t("batakIntroText").split("\n").map((line, i) => <p key={i}>{line}</p>)}
              <label className="duel-intro-hide"><input type="checkbox" checked={introHide} onChange={(e) => setIntroHide(e.target.checked)} /> {t("duelIntroHide")}</label>
              <div className="modal-actions"><button type="button" className="primary duel-intro-ok" onClick={() => { if (introHide) write(INTRO_KEY, "1"); setIntro(false); }}>{t("duelIntroOk")}</button></div>
            </div>
          </div>
        )}
      </div>
    );
  }

  const over = state.phase === "over";
  const entryNow = online ? online.entry : saved!.entry, prizeNow = online ? online.prize : saved!.prize;
  const tc = timeFrac === null ? undefined : timeFrac > 0.5 ? "var(--timer-green)" : timeFrac > 0.2 ? "var(--timer-yellow)" : "var(--timer-red)";
  const cur = state.players[state.current];
  const hint = shownTrick ? (shownTrick.winner === ME ? t("batakTookMe") : t("batakTook", { name: state.players[shownTrick.winner].name })) : over || state.phase === "handEnd" ? ""
    : state.phase === "bid" ? (myTurn ? t("batakBidTitle") : t("batakBidOther", { name: cur.name }))
    : state.phase === "trump" ? (myTurn ? t("batakChooseTrump") : t("batakTrumpOther", { name: cur.name }))
    : myTurn ? t("batakHint") : t("batakHintOther", { name: cur.name });
  const trickPlays = shownTrick ? shownTrick.plays : state.trick;
  const bidLabel = (i: number) => {
    const p = state.players[i];
    if (state.phase === "bid") return p.bid === null ? null : p.bid === 0 ? t("batakPass") : String(p.bid);
    if (i === state.bidder) return `${t("batakBidShort")} ${state.bid}`;
    return null;
  };
  const seat = (i: number) => {
    const p = state.players[i];
    const b = bidLabel(i);
    const turn = !over && state.phase !== "handEnd" && state.current === i;
    return (
      <div key={i} className={`bk-seat bk-${POS[i]} ${turn ? "turn" : ""} ${i === state.bidder && state.phase !== "bid" ? "bidder" : ""} ${shownTrick?.winner === i ? "took" : ""}`} data-seat={i}>
        {shownTrick?.winner === i && <b key={shownTrick.key} className="bk-plus" aria-hidden>+1</b>}
        <Avatar name={p.name} seat={i} size="sm" />
        <span className="bk-seat-info">
          <span className="bk-name">{p.name}</span>
          <span className="bk-stats">
            {b && <b className="bk-bid">{b}</b>}
            {state.phase !== "bid" && <span className="bk-tricks" title={t("batakTricks")}>🂠 {p.tricks}</span>}
            <span className="bk-score" title={t("batakScore")}>★ {p.score}</span>
          </span>
        </span>
        {i !== ME && <span className="bk-backs" aria-label={String(p.handCount)}>{p.handCount}</span>}
      </div>
    );
  };

  return (
    <div className="ct-game pisti-game batak-game">
      <div className="ct-top seat-up pisti-top batak-top">
        <span className="ct-title"><span className="pisti-logo" aria-hidden>♠</span> <span className="ct-title-text">{t("batakTitle")}</span>
          <span className="table-kumbara tier-kumbara" style={kumbaraBorder(myRate().rate)} aria-label={`${t("kumbara")} ${formatChips(bank.balance)}`}><KumbaraIcon size="1.5em" /><b>{formatChips(bank.balance)}</b></span></span>
        <span className="bk-round">{t("batakRound", { n: state.round, m: ROUNDS })}</span>
        {state.trump && <span className={`bk-trump ${redSuit(state.trump) ? "red" : ""}`} aria-label={`${t("batakTrump")} ${SUIT_SYM[state.trump]}`}>{t("batakTrump")}: <b>{SUIT_SYM[state.trump]}</b></span>}
        <span className="bk-top-gap" />
        {seat(2)}
        <span className="bk-top-gap" />
        <MatchChat room="batak" chat={online?.chat} names={state.players.map((p) => p.name)} sound={sound} onNote={setMsg} />
        <button type="button" className="ct-leave exit-square" onClick={() => (over ? exit() : setLeaveAsk(true))} aria-label={t("exitShort")} title={t("exitShort")}><ExitIcon /></button>
      </div>

      <div ref={tableRef} className={`bk-table ${drag?.ok ? "drop-over" : ""}`}>
        {[1, 3].map(seat)}
        <div className="bk-trick" aria-live="polite">
          {trickPlays.map((p) => (
            <PlayingCard key={p.card.id} card={p.card}
              className={`bk-played bk-from-${POS[p.seat]} ${shownTrick?.winner === p.seat ? "win" : ""}`} />
          ))}
          {state.phase === "bid" && myTurn && !dealing && (
            <div className="bk-panel" role="group" aria-label={t("batakBidTitle")}>
              <b>{t("batakBidTitle")}</b>
              <div className="bk-bids">
                {canPass(state) && <button type="button" className="bk-pass" onClick={() => act({ type: "bid", n: 0 })}>{t("batakPass")}</button>}
                {Array.from({ length: HAND - minBid(state) + 1 }, (_, k) => minBid(state) + k).map((n) => (
                  <button key={n} type="button" className="bk-num" onClick={() => act({ type: "bid", n })}>{n}</button>
                ))}
              </div>
            </div>
          )}
          {state.phase === "trump" && myTurn && (
            <div className="bk-panel" role="group" aria-label={t("batakChooseTrump")}>
              <b>{t("batakChooseTrump")}</b>
              <div className="bk-suits">
                {SUITS.map((s) => <button key={s} type="button" className={`bk-suit ${redSuit(s) ? "red" : ""}`} data-suit={s} onClick={() => act({ type: "trump", suit: s })}>{SUIT_SYM[s]}</button>)}
              </div>
            </div>
          )}
        </div>
      </div>

      <p className={`ct-hint pisti-hint batak-hint ${shownTrick ? "took" : ""}`}>{hint}</p>
      <div className={`bk-hand-row ${myTurn ? "turn" : ""} ${timeFrac !== null ? "timed" : ""} ${dealing ? "dealing" : ""}`} style={tc ? ({ "--tc": tc } as CSSProperties) : undefined}>
        {seat(ME)}
        <div className="bk-hand">
          {hand.map((c, i) => (
            <PlayingCard key={c.id} card={c} style={dealing ? dealStyle(i, DEAL_STEP) : undefined}
              className={`hand-card bk-card ${selected === c.id ? "selected" : ""} ${myTurn && state.phase === "play" ? (legalIds.has(c.id) ? "legal" : "illegal") : ""} ${drag?.id === c.id ? "dragged" : ""}`}
              onPointerDown={(e) => startDrag(e, c)} onClick={() => onCardTap(c)} />
          ))}
        </div>
        {secondsLeft !== null && timeFrac !== null && (
          <span className={`timer-badge pisti-timer ${secondsLeft <= 10 ? "urgent" : ""}`} style={{ background: tc }} role="timer" aria-label={t("ctTimer", { n: secondsLeft })}>⏱ {shortLeft(secondsLeft)}</span>
        )}
      </div>

      {msg && <div className="ct-msg" role="status" onClick={() => setMsg(null)}>{msg}</div>}
      {drag && (() => { const dc = hand.find((c) => c.id === drag.id); return dc && (
        <div className={`pisti-ghost ${drag.ok ? "ok" : ""}`} style={{ left: drag.x, top: drag.y, width: drag.w, height: drag.h }} aria-hidden>
          <PlayingCard card={dc} />
        </div>
      ); })()}

      {leaveAsk && (
        <div className="modal-bg" onClick={() => setLeaveAsk(false)}>
          <div className="modal quit-modal" role="alertdialog" onClick={(e) => e.stopPropagation()}>
            <h3>🚪 {t("ctLeaveTitle")}</h3>
            <p>{t("ctLeaveAsk", { n: entryNow.toLocaleString() })}</p>
            <div className="modal-actions">
              <button type="button" className="danger" onClick={() => { setLeaveAsk(false); forfeit(saved); exit(); }}>{t("ctLeaveYes")}</button>
              <button type="button" onClick={() => setLeaveAsk(false)}>{t("ctLeaveLater")}</button>
            </div>
          </div>
        </div>
      )}
      {state.phase === "handEnd" && !shownTrick && <HandEnd state={state} until={online ? online.deadline : undefined} onNext={online && !online.nextHand ? undefined : goNextHand} />}
      {over && !shownTrick && <BatakOver state={state} entry={entryNow} prize={prizeNow} settled={online ? true : !!saved!.settled} payout={online ? online.payout : saved!.payout} sound={sound}
        vibration={settings.vibration !== false} again={!online || online.again ? () => start() : undefined} onMenu={exit} />}
    </div>
  );
}

const newGame = (names: string[]) => newBatak(names, [false, true, true, true], Date.now() % 1_000_000);

/** El dökümü tablosu: ihale, alınan el, bu elin sayısı ve toplam. */
function ResultTable({ state, last }: { state: BatakView; last: boolean }) {
  const r = state.results[state.results.length - 1];
  if (!r) return null;
  return (
    <table className="pisti-result batak-result">
      <thead><tr><th /><th>{t("batakBidShort")}</th><th>{t("batakTricks")}</th><th>{t("batakThisHand")}</th><th>{t("pistiTotal")}</th></tr></thead>
      <tbody>
        {state.players.map((p, i) => (
          <tr key={i} className={i === r.bidder ? "bidder" : ""}>
            <td>{p.name}</td>
            <td>{i === r.bidder ? `${r.bid} ${SUIT_SYM[r.trump]}` : "–"}</td>
            <td>{r.tricks[i]}</td>
            <td className={r.delta[i] < 0 ? "neg" : ""}>{r.delta[i] > 0 ? `+${r.delta[i]}` : r.delta[i]}</td>
            <td><b>{p.score}</b></td>
          </tr>
        ))}
      </tbody>
      {last && <caption>{t("batakRound", { n: state.round, m: ROUNDS })}</caption>}
    </table>
  );
}

/** until: çevrimiçi masada sonraki elin dağıtılacağı an (sunucu dağıtır); yoksa cihazda HAND_END_SECONDS sonra. */
function HandEnd({ state, until, onNext }: { state: BatakView; until?: number | null; onNext?: () => void }) {
  const [end] = useState(() => Date.now() + HAND_END_SECONDS * 1000);
  const at = until ?? end;
  const secs = () => Math.max(0, Math.ceil((at - Date.now()) / 1000));
  const [left, setLeft] = useState(secs);
  const ref = useRef(onNext);
  ref.current = onNext;
  useEffect(() => {
    setLeft(secs());
    const id = window.setInterval(() => {
      setLeft(secs());
      if (secs() <= 0) { window.clearInterval(id); if (until === undefined) ref.current?.(); }
    }, 500);
    return () => window.clearInterval(id);
  }, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  const r = state.results[state.results.length - 1];
  const made = r.delta[r.bidder] >= 0;
  return (
    <div className="modal-bg">
      <div className="modal ct-over pisti-over batak-hand-end" role="dialog">
        <h3>{t("batakHandEnd", { n: state.round })}</h3>
        <p>{made ? `✅ ${t("batakMade", { name: state.players[r.bidder].name })}` : `💥 ${t("batakSank", { name: state.players[r.bidder].name })}`}</p>
        <ResultTable state={state} last={false} />
        <div className="modal-actions">{onNext ? <button type="button" className="primary bk-next" onClick={onNext}>{t("batakNextHand")} · {left}</button> : <p className="muted bk-next-wait">{t("batakNextHand")} · {left}</p>}</div>
      </div>
    </div>
  );
}

function BatakOver({ state, entry, prize, settled, payout, sound, vibration, again, onMenu }: { state: BatakView; entry: number; prize: number; settled: boolean; payout?: number; sound: boolean; vibration: boolean; again?: () => void; onMenu: () => void }) {
  const w = state.winner ?? null;
  const [left, setLeft] = useState<number>(again ? AUTO_NEXT_SECONDS : 0);
  const ref = useRef(again);
  ref.current = again;
  useEffect(() => {
    if (!ref.current) return;
    let n = AUTO_NEXT_SECONDS;
    const id = window.setInterval(() => { n -= 1; setLeft(n); if (n <= 0) { window.clearInterval(id); ref.current?.(); } }, 1000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className="modal-bg">
      <div className="modal ct-over pisti-over batak-over" role="dialog">
        <div className="pisti-over-head">
          {w === ME && settled && (payout ?? prize) > 0 ? <WinKumbara prize={payout ?? prize} from=".batak-top" sound={sound} vibration={vibration} />
            : <h3>{w === ME ? `🎉 ${t("pistiWin")}` : w === null ? `🤝 ${t("ctDrawn")}` : t("pistiLost", { name: state.players[w].name })}</h3>}
          {w !== ME && <p>{w === null ? <>{t("ctRefund")} <Chips amount={entry} /></> : t("ctLostChips", { n: entry.toLocaleString() })}</p>}
        </div>
        <ResultTable state={state} last />
        <div className="modal-actions">
          {again && <button type="button" className="primary ct-again" onClick={again}>{t("ctAgain")}{left > 0 ? ` · ${left}` : ""}</button>}
          <button type="button" className="ct-menu" onClick={onMenu}>{t("ctMenu")}</button>
        </div>
        {left > 0 && <p className="muted small next-auto">{t("autoNextIn", { n: left })}</p>}
      </div>
    </div>
  );
}
