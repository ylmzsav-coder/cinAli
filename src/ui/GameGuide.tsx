import { useState, type ReactNode } from "react";
import { t, type StringKey } from "../i18n";
import { GameIcon, type GameId } from "./GameIcon";
import { NumTile } from "./NumOkey";
import { Die } from "./Tavla";
import { PlayingCard } from "./Pisti";
import { SymTile } from "./Uzay";
import { TileView } from "./TileView";
import { RuleList, wordOkeyRules } from "./LobbyRules";
import type { Card } from "../pisti/engine";
import { COLORS } from "../game/tiles";

/**
 * Resimli "nasıl oynanır" penceresi (bütün oyunlarda aynı): 3–4 adım, her adımda oyunun kendi taşlarıyla bir resim ve bir
 * cümle. "Bütün kurallar" düğmesi uzun metni açar; "Anladım" düğmesi pencerenin altında hep görünür.
 * Oyunun salonuna ilk girişte kendiliğinden açılır (useGuide), sonra "📖 Oyun kuralları" bağlantısıyla.
 */
const N = (c: number, n: number, k: number, okey?: { c: number; n: number }) => <NumTile key={k} tile={{ id: -900 - k, c, n } as never} okey={okey} small />;
const C = (s: Card["s"], r: number, cls = "") => <PlayingCard key={`${s}${r}`} card={{ id: -1, s, r }} className={`guide-card ${cls}`} />;
const S = (fig: string, k = 0) => <SymTile key={`${fig}${k}`} tile={{ id: -500 - k, fig } as never} small />;
const L = (word: string) => <span className="guide-tiles">{[...word].map((l, k) => <TileView key={k} tile={{ id: -700 - k, letter: l, color: COLORS[k % 4] } as never} size="sm" />)}</span>;
const Arrow = ({ down = false }: { down?: boolean }) => <svg className="guide-arrow" viewBox="0 0 24 24" aria-hidden><path d={down ? "M12 3 V19 M5 13 L12 20 L19 13" : "M3 12 H19 M13 5 L20 12 L13 19"} fill="none" stroke="#ffd54f" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const Back = () => <span className="nt nt-back small" />;
const Row = ({ children }: { children: ReactNode }) => <span className="guide-tiles">{children}</span>;

/** Küçük tavla tahtası: pullar [hane, adet, renk]; ok isteğe bağlı. */
function MiniBoard({ men, arrow, tray }: { men: [number, number, "w" | "b"][]; arrow?: [number, number]; tray?: boolean }) {
  const X = (i: number) => 10 + i * 18;
  return (
    <svg className="guide-board" viewBox={`0 0 ${tray ? 138 : 118} 66`} aria-hidden>
      <rect x="1" y="1" width={tray ? 136 : 116} height="64" rx="5" fill="#e6c592" stroke="#6b3b16" strokeWidth="2.4" />
      {[0, 1, 2, 3, 4, 5].map((i) => <path key={i} d={`M${X(i) - 8} 63 L${X(i)} 16 L${X(i) + 8} 63 Z`} fill={i % 2 ? "#8e3420" : "#5a3216"} />)}
      {men.map(([i, n, c]) => Array.from({ length: n }, (_, k) => <circle key={`${i}-${k}`} cx={X(i)} cy={56 - k * 13} r="7" fill={c === "w" ? "#fff" : "#222"} stroke={c === "w" ? "#8a7a55" : "#000"} strokeWidth="1.4" />))}
      {tray && <g><rect x="117" y="5" width="16" height="56" rx="3" fill="#6b3b16" />{[0, 1, 2, 3].map((k) => <rect key={k} x="119" y={53 - k * 8} width="12" height="6" rx="2" fill="#fff" />)}</g>}
      {arrow && <g stroke="#0b7d2b" strokeWidth="3" fill="none" strokeLinecap="round"><path d={`M${arrow[0]} 12 C ${arrow[0] + 10} 2, ${arrow[1] - 12} 2, ${arrow[1]} 12`} /><path d={`M${arrow[1] - 7} 9 L${arrow[1]} 13 L${arrow[1] + 1} 5`} /></g>}
    </svg>
  );
}

const OKEY = { c: 3, n: 5 };
type Step = { text: StringKey; art: ReactNode };
const draw: Step = { text: "g_draw", art: <Row><Back /><Arrow /><i className="guide-rack">{N(0, 4, 1)}{N(0, 5, 2)}{N(0, 6, 3)}</i></Row> };
const sets: Step = { text: "g_sets", art: <span className="guide-two"><Row>{N(1, 3, 1)}{N(1, 4, 2)}{N(1, 5, 3)}</Row><Row>{N(0, 9, 4)}{N(1, 9, 5)}{N(2, 9, 6)}</Row></span> };
const STEPS: Record<GameId, () => Step[]> = {
  okey: () => [draw, sets,
    { text: "g_okey", art: <Row>{N(3, 4, 1)}<Arrow />{N(3, 5, 2, OKEY)}</Row> },
    { text: "g_okeyWin", art: <Row><i className="guide-rack">{N(2, 7, 1)}{N(2, 8, 2)}{N(2, 9, 3)}</i><Arrow /><svg className="guide-finish" viewBox="0 0 24 24" aria-hidden><path d="M5 21 V4 H18 L15 8.5 L18 13 H5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" /></svg></Row> }],
  okey101: () => [draw, sets,
    { text: "g_101open", art: <span className="guide-two"><Row>{N(2, 11, 1)}{N(2, 12, 2)}{N(2, 13, 3)}</Row><b className="guide-num">101</b></span> },
    { text: "g_101win", art: <span className="guide-two"><Row>{N(1, 6, 1)}{N(1, 7, 2)}{N(1, 8, 3)}<Arrow />{N(1, 9, 4)}</Row></span> }],
  tavla: () => [
    { text: "g_tvGoal", art: <MiniBoard men={[[0, 2, "w"], [3, 2, "w"], [5, 2, "w"]]} arrow={[14, 62]} /> },
    { text: "g_tvMove", art: <span className="guide-two"><Row><Die n={4} /><Die n={3} /></Row><b className="guide-num">4 + 3 = 7</b></span> },
    { text: "g_tvHit", art: <MiniBoard men={[[1, 1, "w"], [4, 1, "b"]]} arrow={[30, 80]} /> },
    { text: "g_tvOff", art: <MiniBoard tray men={[[3, 1, "w"], [4, 2, "w"], [5, 2, "w"]]} arrow={[100, 125]} /> }],
  pisti: () => [
    { text: "g_ptPlay", art: <span className="guide-two"><span className="guide-up"><Arrow /></span><Row>{C("H", 7)}{C("S", 10)}{C("D", 3)}</Row></span> },
    { text: "g_ptTake", art: <Row>{C("C", 9)}{C("H", 9, "over")}<Arrow />{C("S", 11)}</Row> },
    { text: "g_ptPisti", art: <span className="guide-two"><Row>{C("D", 8)}{C("C", 8, "over")}</Row><b className="guide-num">+10</b></span> },
    { text: "g_ptScore", art: <Row>{C("D", 10)}<b className="guide-num">3</b>{C("C", 2)}<b className="guide-num">2</b>{C("H", 1)}<b className="guide-num">1</b></Row> }],
  batak: () => [
    { text: "g_bkBid", art: <Row><b className="guide-pill">4</b><b className="guide-pill on">5</b><b className="guide-pill">6</b><b className="guide-num">♠</b></Row> },
    { text: "g_bkFollow", art: <Row>{C("H", 6)}<Arrow />{C("H", 12)}</Row> },
    { text: "g_bkTrick", art: <Row>{C("D", 9)}{C("D", 13, "over")}{C("S", 2, "over win")}</Row> },
    { text: "g_bkScore", art: <span className="guide-two"><b className="guide-num">5 / 5 = +5</b><b className="guide-num bad">4 / 5 = −5</b></span> }],
  uzay: () => [draw2(["mars", "sun"]),
    { text: "g_uzGoal", art: <Row>{S("saturn")}{S("moon")}{S("alien")}<b className="guide-num">14</b></Row> },
    { text: "g_joker", art: <Row>{S("bulb")}<b className="guide-num">=</b>{S("world")}</Row> }],
  cifte: () => [
    { text: "g_cfTurn", art: <Row><span className="ct-tile ct-back small guide-back"><span>?</span></span><Arrow />{S("venus")}<Arrow />{S("blank")}</Row> },
    { text: "g_cfGoal", art: <Row>{S("mars", 1)}{S("mars", 2)}<b className="guide-num">× 10</b></Row> },
    { text: "g_joker", art: <Row>{S("jstar")}<b className="guide-num">=</b>{S("moon")}</Row> }],
  wordokey: () => [
    { text: "g_draw", art: <Row><span className="tile tile-sm tile-back" /><Arrow />{L("A")}</Row> },
    { text: "g_woWord", art: L("KALEM") },
    { text: "g_woOpen", art: <span className="guide-two">{L("MASA")}<b className="guide-num">✓</b></span> },
    { text: "g_woWin", art: <Row>{L("KALE")}<Arrow />{L("M")}</Row> }],
};
function draw2(figs: string[]): Step { return { text: "g_draw", art: <Row><span className="ct-tile ct-back small guide-back"><span>?</span></span><Arrow />{figs.map((f) => S(f))}</Row> }; }

const TEXT: Record<Exclude<GameId, "wordokey">, { title: StringKey; text: StringKey }> = {
  okey: { title: "okIntroTitle", text: "okIntroText" }, okey101: { title: "ok101IntroTitle", text: "ok101IntroText" },
  tavla: { title: "tavlaIntroTitle", text: "tavlaIntroText" }, pisti: { title: "pistiIntroTitle", text: "pistiIntroText" },
  batak: { title: "batakIntroTitle", text: "batakIntroText" }, uzay: { title: "uzIntroTitle", text: "uzIntroText" },
  cifte: { title: "cfIntroTitle", text: "cfIntroText" },
};

export function GameGuide({ game, onClose }: { game: GameId; onClose: () => void }) {
  const [all, setAll] = useState(false);
  const title = game === "wordokey" ? t("ctRules") : t(TEXT[game].title);
  const steps = STEPS[game]();
  return (
    <div className="modal-bg duel-intro-bg" onClick={onClose}>
      <div className={`modal duel-intro game-guide guide-${game}`} role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <h3><GameIcon game={game} size="1.5em" /> {title}</h3>
        <div className="guide-body">
          {all ? (game === "wordokey" ? <RuleList items={wordOkeyRules()} /> : <div className="guide-text">{t(TEXT[game].text).split("\n").map((line, i) => <p key={i}>{line}</p>)}</div>)
            : <ol className={`guide-steps n${steps.length}`}>{steps.map((s, i) => <li key={s.text}><span className="guide-art" aria-hidden>{s.art}</span><span className="guide-say"><b className="guide-no">{i + 1}</b> {t(s.text)}</span></li>)}</ol>}
        </div>
        <div className="modal-actions guide-foot">
          <button type="button" className="guide-all" onClick={() => setAll(!all)}>{t(all ? "guideShort" : "guideAll")}</button>
          <button type="button" className="primary duel-intro-ok" onClick={onClose}>{t("duelIntroOk")}</button>
        </div>
      </div>
    </div>
  );
}

/** İlk girişte kendiliğinden açılır; kapatınca bir daha kendiliğinden açılmaz (cihazda INTRO_KEY). */
export function useGuide(key: string, auto: boolean) {
  const [open, setOpen] = useState(() => { if (!auto) return false; try { return localStorage.getItem(key) === null; } catch { return false; } });
  return { open, show: () => setOpen(true), close: () => { try { localStorage.setItem(key, "1"); } catch { /* yok */ } setOpen(false); } };
}
