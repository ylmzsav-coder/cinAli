/**
 * Uzay ve Çiftetelli kuralları tek yerde: hem cihazdaki oyun (MatchGame) hem çevrimiçi
 * masa (sunucu) aynı fonksiyonları kullanır.
 */
import { type CState, drawTile, takeDiscard } from "./engine";
import { autoStep as uzayAuto, botStep as uzayBot, discardUzay, newUzay, type UState } from "../uzay/engine";
import { autoStep as cifteAuto, botStep as cifteBot, discardCifte, drawCifte, newCifte, takeCifte, type CfState } from "../cifte/engine";

export type MatchGameId = "uzay" | "cifte";
type S = CState<string>;

export interface MatchRules {
  newGame: (names: string[], bots: boolean[], seed: number) => S;
  botStep: (s: S) => S;
  autoStep: (s: S) => S;
  draw: (s: S) => S;
  take: (s: S) => S;
  discard: (s: S, id: number) => S;
}

export const MATCH_RULES: Record<MatchGameId, MatchRules> = {
  uzay: {
    newGame: (n, b, seed) => newUzay(n, b, seed) as unknown as S,
    botStep: (s) => uzayBot(s as unknown as UState) as unknown as S,
    autoStep: (s) => uzayAuto(s as unknown as UState) as unknown as S,
    draw: (s) => drawTile(s),
    take: (s) => takeDiscard(s),
    discard: (s, id) => discardUzay(s as unknown as UState, id) as unknown as S,
  },
  cifte: {
    newGame: (n, b, seed) => newCifte(n, b, seed) as unknown as S,
    botStep: (s) => cifteBot(s as unknown as CfState) as unknown as S,
    autoStep: (s) => cifteAuto(s as unknown as CfState) as unknown as S,
    draw: (s) => drawCifte(s as unknown as CfState) as unknown as S,
    take: (s) => takeCifte(s as unknown as CfState) as unknown as S,
    discard: (s, id) => discardCifte(s as unknown as CfState, id) as unknown as S,
  },
};

/** Çevrimiçi masada oyuncunun hamlesi. */
export type MatchAction = { type: "draw" } | { type: "take" } | { type: "discard"; tileId: number };

/** Herkese açık görünüm: ıstakalar ve deste gizli (yalnızca sayıları), tohum gizli. */
export interface MatchView {
  v: number;
  players: { name: string; bot: boolean; rackCount: number }[];
  deckCount: number;
  discards: S["discards"];
  current: number;
  phase: S["phase"];
  winner: number | null;
  turns: number;
  reshuffles: number;
}

export function matchView(s: S): MatchView {
  return {
    v: s.v,
    players: s.players.map((p) => ({ name: p.name, bot: p.bot, rackCount: p.rack.length })),
    deckCount: s.deck.length,
    discards: s.discards,
    current: s.current,
    phase: s.phase,
    winner: s.winner ?? null,
    turns: s.turns,
    reshuffles: s.reshuffles ?? 0,
  };
}

/**
 * İstemci: kendi koltuğumuz 0 olacak şekilde döndürülmüş durum (MatchGame'in beklediği biçim).
 * Rakip ıstakaları ve deste yer tutucu taşlardır (yalnızca sayıları bilinir).
 */
export function rotatedMatch(view: MatchView, mySeat: number, myRack: S["deck"], seed: number): S {
  const n = view.players.length;
  const rot = <T,>(arr: T[]) => arr.map((_, i) => arr[(i + mySeat) % n]);
  const r = (i: number) => (i - mySeat + n) % n;
  return {
    v: view.v,
    seed,
    players: rot(view.players).map((p, i) => ({
      name: p.name,
      bot: p.bot,
      rack: i === 0 ? myRack : Array.from({ length: p.rackCount }, (_, k) => ({ id: -(i * 100 + k + 1), fig: null })),
    })),
    deck: Array.from({ length: view.deckCount }, (_, k) => ({ id: -(10_000 + k), fig: null })),
    discards: rot(view.discards),
    current: r(view.current),
    phase: view.phase,
    winner: view.winner === null ? null : r(view.winner),
    turns: view.turns,
    reshuffles: view.reshuffles,
  };
}
