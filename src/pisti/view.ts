/**
 * Pişti: herkese açık görünüm (çevrimiçi masada sunucu gönderir; cihazdaki oyun da aynısını kullanır).
 * Deste, rakibin eli ve ortadaki kapalı kâğıtlar gizlidir (yalnızca sayıları); alınan kâğıtların yalnızca sayıları ve sayı tutarı.
 */
import { scores, type Card, type PMove, type PState } from "./engine";

export interface PistiView {
  v: number;
  players: { name: string; bot: boolean; handCount: number; cards: number; points: number; pisti: number; most: number; total: number }[];
  deckCount: number;
  /** Ortadaki açık kâğıtlar (kapalılar sayılır, gösterilmez) */
  pile: Card[];
  closed: number;
  current: number;
  phase: PState["phase"];
  winner: number | null;
  turns: number;
  round: number;
  last: PMove | null;
}

export function pistiView(s: PState): PistiView {
  const sc = scores(s);
  return {
    v: s.v,
    players: s.players.map((p, i) => ({ name: p.name, bot: p.bot, handCount: p.hand.length, ...sc[i] })),
    deckCount: s.deck.length,
    pile: s.pile.slice(s.closed),
    closed: Math.min(s.closed, s.pile.length),
    current: s.current,
    phase: s.phase,
    winner: s.phase === "over" ? s.winner ?? null : null,
    turns: s.turns,
    round: s.round,
    last: s.last,
  };
}

/** İstemci: kendi koltuğumuz 0 olacak şekilde döndürülmüş görünüm. */
export function rotatedPisti(v: PistiView, mySeat: number): PistiView {
  const n = v.players.length;
  const r = (i: number) => (i - mySeat + n) % n;
  return {
    ...v,
    players: v.players.map((_, i) => v.players[(i + mySeat) % n]),
    current: r(v.current),
    winner: v.winner === null ? null : r(v.winner),
    last: v.last ? { ...v.last, seat: r(v.last.seat) } : null,
  };
}
