/**
 * Çifte Telli: masa seçimi (giriş ücreti), oyun ekranı ve sonuç penceresi.
 * Diğer üç oyuncu şimdilik bilgisayar. Oyun cihazda saklanır; çıkıp dönünce kaldığı yerden sürer.
 */
import { useEffect, useMemo, useState } from "react";
import { CState, CTile, FigId, PAIRS_TO_WIN, SPECIES, botStep, discardTile, drawTile, newCifte, pairCount, prevOf, speciesOf, sexOf, takeDiscard } from "../cifte/engine";
import { FigPhoto, JokerArt } from "../cifte/art";
import { CIFTE_STAKES } from "../economy/config";
import { wallet } from "../economy/wallet";
import { botNames, t, tk } from "../i18n";
import { tileSound } from "../feedback";
import type { Settings } from "../storage";
import { Avatar } from "./Profile";
import { Chips } from "./Chips";

const ME = 0;
const SAVE_KEY = "wordokey.cifte";
const STAKE_KEY = "wordokey.cifteStake";
const INTRO_KEY = "wordokey.cifteIntroHide";

interface Saved { state: CState; entry: number; prize: number; settled?: boolean; payout?: number }

const read = <T,>(k: string): T | null => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : null; } catch { return null; } };
const write = (k: string, v: unknown) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* yok */ } };
export const loadCifte = (): Saved | null => { const s = read<Saved>(SAVE_KEY); return s?.state?.v === 1 ? s : null; };
/** Ana menü için: yarım kalan Çifte Telli oyunu var mı? */
export const cifteWaiting = () => { const s = loadCifte(); return !!s && s.state.phase !== "over"; };

/** Taş üzerindeki ad (ör. HOROZ, TAVUK; adı aynı olanlarda GORİL (E), GORİL (D)). */
export const figName = (f: FigId | null) => {
  if (!f) return tk("ctFig_tarzan");
  const name = tk(`ctFig_${f}`);
  // Erkeğiyle dişisinin adı aynı olan hayvanlarda (aslan, goril, fil) adın sonuna (E) / (D) eklenir
  const sp = speciesOf(f);
  if (tk(`ctFig_${sp}-e`) !== tk(`ctFig_${sp}-d`)) return name;
  return `${name} (${t(sexOf(f) === "e" ? "ctSexE" : "ctSexD")})`;
};

export function FigTile({ tile, selected, onClick, small, paired }: { tile: CTile; selected?: boolean; onClick?: () => void; small?: boolean; paired?: boolean }) {
  const f = tile.fig;
  const name = figName(f);
  return (
    <button type="button" className={`ct-tile ${selected ? "sel" : ""} ${small ? "small" : ""} ${f ? "" : "joker"} ${paired ? "paired" : ""}`} onClick={onClick} aria-label={name} aria-pressed={selected}>
      <span className="ct-art">
        {f ? <FigPhoto fig={f} /> : <JokerArt />}
        {!f && <span className="ct-joker-j top" aria-hidden>J</span>}
        {!f && <span className="ct-joker-j bottom" aria-hidden>J</span>}
      </span>
      <span className="ct-name">{name}</span>
    </button>
  );
}

/**
 * Sayılan çiftler (her hayvandan bir çift): önce erkek + dişi, sonra eşi eksik taş + Tarzan,
 * artan iki Tarzan da bir çift. Dönen her dizi bir çifttir (taş kimlikleri).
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

export function CifteTelli({ settings, onBack, onShop }: { settings: Settings; onBack: () => void; onShop: () => void }) {
  const [saved, setSaved] = useState<Saved | null>(() => loadCifte());
  const [entry, setEntry] = useState(() => read<number>(STAKE_KEY) ?? CIFTE_STAKES[0].entry);
  const [intro, setIntro] = useState(() => read<string>(INTRO_KEY) !== "1");
  const [introHide, setIntroHide] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [order, setOrder] = useState<number[]>([]);
  const [leaveAsk, setLeaveAsk] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const name = settings.name || t("defaultName");
  const sound = settings.sound !== false;

  const save = (s: Saved | null) => { setSaved(s); write(SAVE_KEY, s); };
  useEffect(() => {
    if (!msg) return;
    const id = setTimeout(() => setMsg(null), 2800);
    return () => clearTimeout(id);
  }, [msg]);

  const start = (e = entry) => {
    const stake = CIFTE_STAKES.find((x) => x.entry === e) ?? CIFTE_STAKES[0];
    if (!wallet.spend(stake.entry, "masa-giris", "cifte")) { setMsg(t("ctNeedChips", { need: stake.entry.toLocaleString() })); return; }
    const pool = botNames().slice().sort(() => Math.random() - 0.5);
    const state = newCifte([name, pool[0], pool[1], pool[2]], [false, true, true, true], Date.now() % 1_000_000);
    setSelected(null);
    setOrder([]);
    save({ state, entry: stake.entry, prize: stake.prize });
  };

  // Oyun bitince ödeme: kazanana ödül, berabere biterse giriş iadesi
  useEffect(() => {
    if (!saved || saved.settled || saved.state.phase !== "over") return;
    const w = saved.state.winner;
    const amount = w === ME ? saved.prize : w === null ? saved.entry : 0;
    if (amount > 0) wallet.add(amount, w === ME ? "masa-odul" : "iade", "cifte");
    save({ ...saved, settled: true, payout: amount });
  }, [saved]); // eslint-disable-line react-hooks/exhaustive-deps

  // Bilgisayarların sırası
  const state = saved?.state;
  useEffect(() => {
    if (!saved || !state || state.phase === "over" || state.current === ME) return;
    const id = setTimeout(() => {
      const next = botStep(state);
      if (sound && next.phase === "draw") tileSound("discard");
      save({ ...saved, state: next });
    }, state.phase === "draw" ? 650 : 900);
    return () => clearTimeout(id);
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  // Istaka sırası: oyuncunun dizdiği sıra korunur, yeni gelen taş sona eklenir
  const rack = useMemo(() => {
    const r = state?.players[ME].rack ?? [];
    const byId = new Map(r.map((x) => [x.id, x]));
    const kept = order.filter((id) => byId.has(id)).map((id) => byId.get(id)!);
    return kept.concat(r.filter((x) => !order.includes(x.id)));
  }, [state, order]);
  // Sayılan çiftlerdeki taşlar yeşil çerçeveyle işaretlenir
  const paired = useMemo(() => new Set(pairsOf(rack).flat()), [rack]);

  if (!saved || !state) {
    return (
      <div className="lobby ozel-lobby duel-lobby ct-lobby">
        <div className="lobby-felt">
          <button type="button" className="leave-round" onClick={onBack}>{t("leaveTableShort")}</button>
          <div className="seat-top room-seat"><span className="room-radar small" aria-hidden><span>💞</span></span> {t("ctTitle")} · {t("ctFourPlayers")}</div>
          <div className="lobby-me"><Avatar name={name} seat={0} size="md" /><span>{name}</span></div>
          <div className="lobby-panel">
            <div className="lobby-info">
              <div className="duel-stakes" role="radiogroup" aria-label={t("entry")}>
                {CIFTE_STAKES.map((x) => (
                  <button key={x.entry} type="button" role="radio" aria-checked={entry === x.entry} className={`duel-stake ${entry === x.entry ? "on" : ""}`} onClick={() => { setEntry(x.entry); write(STAKE_KEY, x.entry); }}>
                    <span>{t("entry")} <Chips amount={x.entry} /></span>
                    <span>→ {t("toWinner")} <Chips amount={x.prize} /></span>
                  </button>
                ))}
              </div>
              <div className="two-choices ct-choices">
                <button type="button" className="ct-rules-btn" onClick={() => setIntro(true)}>📖 {t("ctRules")}</button>
                <button type="button" className="duel-bot ct-start" onClick={() => start()}>🤖 {t("tpBot")}</button>
              </div>
              {msg && <p className="duel-soon">{msg} <button type="button" className="link" onClick={onShop}>{t("shop")}</button></p>}
            </div>
          </div>
        </div>
        {intro && (
          <div className="modal-bg duel-intro-bg" onClick={() => setIntro(false)}>
            <div className="modal duel-intro" role="dialog" aria-label={t("ctTitle")} onClick={(e) => e.stopPropagation()}>
              <h3>💞 {t("ctIntroTitle")}</h3>
              {t("ctIntroText").split("\n").map((line, i) => <p key={i}>{line}</p>)}
              <label className="duel-intro-hide"><input type="checkbox" checked={introHide} onChange={(e) => setIntroHide(e.target.checked)} /> {t("duelIntroHide")}</label>
              <div className="modal-actions"><button type="button" className="primary duel-intro-ok" onClick={() => { if (introHide) write(INTRO_KEY, "1"); setIntro(false); }}>{t("duelIntroOk")}</button></div>
            </div>
          </div>
        )}
      </div>
    );
  }

  const myTurn = state.current === ME && state.phase !== "over";
  const leftPile = state.discards[prevOf(ME)];
  const leftTop = leftPile[leftPile.length - 1];
  const pairs = Math.min(PAIRS_TO_WIN, pairCount(state.players[ME].rack));
  const act = (f: (s: CState) => CState, snd?: "pick" | "discard") => {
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
      const ids = rack.map((x) => x.id);
      const a = ids.indexOf(selected), b = ids.indexOf(id);
      [ids[a], ids[b]] = [ids[b], ids[a]];
      setOrder(ids);
      setSelected(null);
      return;
    }
    setSelected(selected === id ? null : id);
  };
  const hint = state.phase === "over" ? "" : !myTurn ? t("ctHintOther", { name: state.players[state.current].name })
    : state.phase === "draw" ? t("ctHintDraw") : state.turns === 0 ? t("ctHintFirst") : t("ctHintDiscard");
  // Oturma düzeni: sol = bir önceki (taşını aldığım), üst = karşı, sağ = bir sonraki
  const seats: [number, string][] = [[3, "left"], [2, "top"], [1, "right"]];
  const over = state.phase === "over";
  const w = state.winner ?? null;

  return (
    <div className="ct-game">
      <div className="ct-top">
        <button type="button" className="ct-leave" onClick={() => (over ? (save(null), onBack()) : setLeaveAsk(true))}>{t("leaveTableShort")}</button>
        <span className="ct-title">💞 {t("ctTitle")} · {t("toWinner")} <Chips amount={saved.prize} /></span>
        <span className="ct-pairs" aria-live="polite">{t("ctPairs", { n: pairs, total: PAIRS_TO_WIN })}</span>
      </div>
      <div className="ct-table">
        {seats.map(([i, pos]) => {
          const p = state.players[i];
          const top = state.discards[i][state.discards[i].length - 1];
          return (
            <div key={i} className={`ct-seat ct-${pos} ${state.current === i && !over ? "turn" : ""}`}>
              <Avatar name={p.name} seat={i} size="sm" />
              <span className="ct-seat-name">{p.name} · {p.rack.length}</span>
              <span className="ct-pile">{top ? <FigTile tile={top} small onClick={i === prevOf(ME) && myTurn && state.phase === "draw" ? () => act(takeDiscard, "pick") : undefined} /> : <span className="ct-empty" />}</span>
              {i === prevOf(ME) && myTurn && state.phase === "draw" && leftTop && <span className="ct-take-tag">⬇ {t("ctTake")}</span>}
            </div>
          );
        })}
        <div className="ct-center">
          <button type="button" className={`ct-deck ${myTurn && state.phase === "draw" ? "ready" : ""}`} disabled={!(myTurn && state.phase === "draw")} onClick={() => act(drawTile, "pick")} aria-label={t("ctDeck")}>
            <span className="ct-deck-n">{state.deck.length}</span>
            <span>{t("ctDeck")}</span>
          </button>
          <p className="ct-hint">{hint}</p>
        </div>
      </div>
      <div className="ct-rack-row">
        <div className="ct-rack" role="list">
          {rack.map((x) => <FigTile key={x.id} tile={x} paired={paired.has(x.id)} selected={selected === x.id} onClick={() => onTile(x.id)} />)}
        </div>
        <div className="ct-actions">
          <button type="button" className="ct-sort" onClick={() => { setOrder(sortRack(rack).map((x) => x.id)); setSelected(null); }}>↕ {t("ctSort")}</button>
          <button type="button" className={`ct-discard ${myTurn && state.phase === "discard" && selected !== null ? "ready" : ""}`}
            disabled={!(myTurn && state.phase === "discard")}
            onClick={() => (selected === null ? setMsg(t("ctPickTile")) : act((s) => discardTile(s, selected), "discard"))}>➜ {t("ctDiscard")}</button>
        </div>
      </div>
      {msg && <div className="ct-msg" role="status" onClick={() => setMsg(null)}>{msg}</div>}

      {leaveAsk && (
        <div className="modal-bg" onClick={() => setLeaveAsk(false)}>
          <div className="modal quit-modal" role="alertdialog" onClick={(e) => e.stopPropagation()}>
            <h3>🚪 {t("ctLeaveTitle")}</h3>
            <p>{t("ctLeaveAsk", { n: saved.entry.toLocaleString() })}</p>
            <div className="modal-actions">
              <button type="button" className="danger" onClick={() => { setLeaveAsk(false); save(null); onBack(); }}>{t("ctLeaveYes")}</button>
              <button type="button" onClick={() => { setLeaveAsk(false); onBack(); }}>{t("ctLeaveLater")}</button>
            </div>
          </div>
        </div>
      )}
      {over && (
        <div className="modal-bg">
          <div className="modal ct-over" role="dialog">
            <h3>{w === ME ? `🎉 ${t("ctWin")}` : w === null ? `🤝 ${t("ctDrawn")}` : `💞 ${t("ctLost", { name: state.players[w].name })}`}</h3>
            {w !== null && <div className="ct-win-rack">{sortRack(state.players[w].rack).map((x) => <FigTile key={x.id} tile={x} small />)}</div>}
            <p>{w === ME ? <>+<Chips amount={saved.prize} /></> : w === null ? <>{t("ctRefund")} <Chips amount={saved.entry} /></> : t("ctLostChips", { n: saved.entry.toLocaleString() })}</p>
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
