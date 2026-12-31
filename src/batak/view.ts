/**
 * Batak: herkese açık görünüm (çevrimiçi masada sunucu gönderir; cihazdaki oyun da aynısını kullanır).
 * Eller ve tohum gizlidir (yalnızca kâğıt sayıları). log: bu elde atılan bütün kâğıtlar, atan koltukla;
 * sunucuda bilgisayarlar bir anda oynadığı için ekran bu kayıttan kâğıtları tek tek gösterir (batakFrame).
 */
import { nextSeat, PLAYERS, winningPlay, type BState, type HandResult, type Play, type Suit } from "./engine";

export interface BatakView {
  v: number;
  players: { name: string; bot: boolean; handCount: number; bid: number | null; tricks: number; score: number }[];
  dealer: number;
  round: number;
  phase: BState["phase"];
  current: number;
  bid: number;
  bidder: number | null;
  trump: Suit | null;
  trumpBroken: boolean;
  trick: Play[];
  lastTrick: Play[] | null;
  lastWinner: number | null;
  log: Play[];
  turns: number;
  results: HandResult[];
  winner: number | null;
}

/** Bu elde atılan kâğıtlar ve atanlar: ilk kâğıt ihaleyi alanın, sonra her eli alan başlar. */
function playLog(s: BState): Play[] {
  const log: Play[] = [];
  let seat = s.bidder ?? 0;
  for (const card of s.played) {
    log.push({ seat, card });
    seat = log.length % PLAYERS === 0 ? winningPlay(log.slice(-PLAYERS), s.trump)!.seat : nextSeat(seat);
  }
  return log;
}

export function batakView(s: BState): BatakView {
  return {
    v: s.v,
    players: s.players.map((p) => ({ name: p.name, bot: p.bot, handCount: p.hand.length, bid: p.bid, tricks: p.tricks, score: p.score })),
    dealer: s.dealer,
    round: s.round,
    phase: s.phase,
    current: s.current,
    bid: s.bid,
    bidder: s.bidder,
    trump: s.trump,
    trumpBroken: s.trumpBroken,
    trick: s.trick,
    lastTrick: s.lastTrick,
    lastWinner: s.lastWinner,
    log: playLog(s),
    turns: s.turns,
    results: s.results,
    winner: s.phase === "over" ? s.winner ?? null : null,
  };
}

/** İstemci: kendi koltuğumuz 0 olacak şekilde döndürülmüş görünüm. */
export function rotatedBatak(v: BatakView, mySeat: number): BatakView {
  const n = v.players.length;
  const r = (i: number) => (i - mySeat + n) % n;
  const rn = (i: number | null) => (i === null ? null : r(i));
  const plays = (ps: Play[]) => ps.map((p) => ({ ...p, seat: r(p.seat) }));
  const turn = <T,>(a: T[]) => a.map((_, i) => a[(i + mySeat) % n]);
  return {
    ...v,
    players: turn(v.players),
    dealer: r(v.dealer),
    current: r(v.current),
    bidder: rn(v.bidder),
    trick: plays(v.trick),
    lastTrick: v.lastTrick ? plays(v.lastTrick) : null,
    lastWinner: rn(v.lastWinner),
    log: plays(v.log),
    results: v.results.map((x) => ({ ...x, bidder: r(x.bidder), tricks: turn(x.tricks), delta: turn(x.delta) })),
    winner: rn(v.winner),
  };
}

/** Elin ilk n kâğıdı atılmışken masanın görünümü (n kaydın sonuysa görünümün kendisi). */
export function batakFrame(v: BatakView, n: number): BatakView {
  if (n >= v.log.length) return v;
  const shown = v.log.slice(0, n);
  const full = Math.floor(n / PLAYERS);
  const tricks = v.players.map(() => 0);
  let lastTrick: Play[] | null = null, lastWinner: number | null = null;
  for (let k = 0; k < full; k++) {
    lastTrick = shown.slice(k * PLAYERS, (k + 1) * PLAYERS);
    lastWinner = winningPlay(lastTrick, v.trump)!.seat;
    tricks[lastWinner]++;
  }
  // El bittiyse sayılar son kâğıt gösterilene kadar eski hâliyle kalır
  const ended = v.phase === "handEnd" || v.phase === "over";
  const delta = ended ? v.results[v.results.length - 1]?.delta : undefined;
  return {
    ...v,
    players: v.players.map((p, i) => ({
      ...p, tricks: tricks[i], score: p.score - (delta?.[i] ?? 0),
      handCount: p.handCount + v.log.slice(n).filter((x) => x.seat === i).length,
    })),
    phase: "play",
    current: v.log[n].seat,
    trumpBroken: shown.some((p) => p.card.s === v.trump),
    trick: shown.slice(full * PLAYERS),
    lastTrick,
    lastWinner,
    turns: v.turns - (v.log.length - n),
    results: delta ? v.results.slice(0, -1) : v.results,
    winner: null,
  };
}
