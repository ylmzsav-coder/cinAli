/**
 * Kelime Düellosu: iki kişilik, süresiz puan oyunu (Word Okey taşları ve ıstakasıyla).
 *
 * - Herkese 14 taş dağıtılır; taş çekme, taş atma ve yerdeki kelimeye işleme yoktur.
 * - Sırası gelen oyuncu ıstakasında kelimelerini dizer ve "Eli Aç" der: kelimeler yere açılır,
 *   değerleri (harflerin alfabedeki sırası) oyuncunun hanesine yazılır; 101 şartı yoktur.
 *   Açtığı taş kadar desteden çeker (ıstaka yine 14 olur) ve sıra rakibe geçer.
 * - Kelime kuramayan oyuncu seçtiği taşları desteyle değiştirebilir ya da pas geçebilir.
 * - Deste bitince oyun, bir oyuncu ıstakasını bitirene ya da iki oyuncu arka arkaya pas
 *   geçene kadar sürer. Deste bitmeden de iki oyuncu ikişer kez arka arkaya pas/değiştir
 *   yaparsa oyun biter. En çok puanı toplayan kazanır; eşitse berabere.
 */
import { Dictionary } from "./dictionary";
import { GameError, GameState, WordSpec, buildWord, newGame, nextIndex, placedValue, wordString } from "./engine";
import { BOT_PROFILES, BotLevel, candidateWords, jokersNeeded, poolOf, specFor, vocabularyFor } from "./bot";
import { DictWord } from "./dictionary";
import { letterValue } from "./lang";
import { makeRng, shuffle } from "./tiles";

export const DUEL_HAND = 14;
/** Deste bitmeden oyunu bitiren arka arkaya pas/değiştir sayısı (iki oyuncu ikişer kez). */
export const DUEL_STALL_PASSES = 4;

const clone = (s: GameState): GameState => structuredClone(s);

/** Yeni düello: iki oyuncuya 14'er taş (başlayana fazladan taş verilmez). */
export function newDuel(names: [string, string], bots: [boolean, boolean], seed: number): GameState {
  const s = newGame(names, bots, 1, seed);
  for (const p of s.players) while (p.rack.length > DUEL_HAND) s.deck.unshift(p.rack.pop()!);
  s.duel = true;
  s.passes = 0;
  s.phase = "play";
  return s;
}

function nextTurn(state: GameState): GameState {
  state.current = nextIndex(state, state.current);
  state.phase = "play";
  state.turnPlays = 0;
  return state;
}

function refill(state: GameState, i: number) {
  const p = state.players[i];
  while (p.rack.length < DUEL_HAND && state.deck.length) p.rack.push(state.deck.pop()!);
}

/** Oyun sonu: en çok puanı toplayan kazanır (eşitlikte kazanan yok, berabere). */
function endDuel(state: GameState): GameState {
  const scores = state.players.map((p) => p.points ?? 0);
  const max = Math.max(...scores);
  const top = scores.flatMap((v, i) => (v === max ? [i] : []));
  const winner = top.length === 1 ? top[0] : null;
  state.history.push(scores);
  (state.results ??= []).push({ winner, colorWin: null });
  state.lastResult = { winner, colorWin: null, scores, laidPoints: scores, rackPoints: scores.map(() => 0), bonus: 0, reason: "finished" };
  state.phase = "gameOver";
  state.log.push(winner === null ? { k: "duelTie" } : { k: "duelWon", p: { name: state.players[winner].name, n: max } });
  return state;
}

/** Eli Aç: ıstakadaki kelimeler yere açılır, değerleri haneye yazılır, ıstaka 14'e tamamlanır. */
export function duelOpen(dict: Dictionary, prev: GameState, specs: WordSpec[]): GameState {
  if (!prev.duel || prev.phase !== "play") throw new GameError("notNow");
  if (!specs.length) throw new GameError("chooseWords");
  const state = clone(prev);
  const i = state.current;
  const p = state.players[i];
  const all = specs.flatMap((s) => s.tileIds);
  if (new Set(all).size !== all.length) throw new GameError("tileInTwoWords");
  const words = specs.map((s) => buildWord(dict, p.rack, s, state.minWord));
  const used = new Set(all);
  p.rack = p.rack.filter((t) => !used.has(t.id));
  let total = 0;
  for (const w of words) {
    state.table.push({ id: state.nextWordId++, owner: i, tiles: w });
    p.laid.push(...w.map((x) => x.tile));
    const v = placedValue(w);
    total += v;
    p.bestPlay = Math.max(p.bestPlay ?? 0, v);
  }
  p.points = (p.points ?? 0) + total;
  p.plays = (p.plays ?? 0) + 1;
  state.log.push({ k: "duelOpened", p: { name: p.name, total, words: words.map(wordString).join(", ") } });
  refill(state, i);
  state.passes = 0;
  if (p.rack.length === 0) return endDuel(state);
  return nextTurn(state);
}

function afterPass(state: GameState): GameState {
  state.passes = (state.passes ?? 0) + 1;
  if ((state.deck.length === 0 && state.passes >= state.players.length) || state.passes >= DUEL_STALL_PASSES) return endDuel(state);
  return nextTurn(state);
}

/** Pas: sıra rakibe geçer. */
export function duelPass(prev: GameState): GameState {
  if (!prev.duel || prev.phase !== "play") throw new GameError("notNow");
  const state = clone(prev);
  state.log.push({ k: "duelPassed", p: { name: state.players[state.current].name } });
  return afterPass(state);
}

/** Seçilen taşları desteyle değiştirir (sıra rakibe geçer). */
export function duelExchange(prev: GameState, tileIds: number[]): GameState {
  if (!prev.duel || prev.phase !== "play") throw new GameError("notNow");
  if (!tileIds.length) return duelPass(prev);
  if (prev.deck.length < tileIds.length) throw new GameError("duelSwapDeck", { n: prev.deck.length });
  const state = clone(prev);
  const p = state.players[state.current];
  const ids = new Set(tileIds);
  const back = p.rack.filter((t) => ids.has(t.id));
  if (back.length !== ids.size) throw new GameError("notNow");
  p.rack = p.rack.filter((t) => !ids.has(t.id));
  const drawn = state.deck.splice(state.deck.length - back.length, back.length);
  p.rack.push(...drawn);
  const rng = makeRng(state.seed * 7919 + state.log.length);
  state.deck = shuffle([...state.deck, ...back], rng);
  state.log.push({ k: "duelSwapped", p: { name: p.name, n: back.length } });
  return afterPass(state);
}

/** Bilgisayar için en değerli bağımsız kelime takımı (en çok maxWords kelime). */
export function bestDuelPlay(vocab: DictWord[], rack: GameState["players"][number]["rack"], maxWords: number): string[] | null {
  const list = candidateWords(vocab, rack).slice().sort((a, b) => b.value - a.value).slice(0, 250);
  const pool = poolOf(rack);
  let best: { words: string[]; value: number } | null = null;
  let budget = 5000;
  const chosen: string[] = [];
  const rec = (start: number, counts: Uint8Array, jokers: number, used: number, value: number) => {
    if (--budget < 0) return;
    if (chosen.length && (!best || value > best.value)) best = { words: chosen.slice(), value };
    if (chosen.length >= maxWords) return;
    for (let k = start; k < list.length; k++) {
      const w = list[k];
      if (used + w.len > pool.size) continue;
      const need = jokersNeeded(w, counts, jokers);
      if (need < 0) continue;
      const next = counts.slice();
      for (let c = 0; c < next.length; c++) next[c] = Math.max(0, next[c] - w.counts[c]);
      chosen.push(w.word);
      rec(k + 1, next, jokers - need, used + w.len, value + w.value);
      chosen.pop();
      if (budget < 0) return;
    }
  };
  rec(0, pool.counts, pool.jokers, 0, 0);
  return best ? (best as { words: string[] }).words : null;
}

/** Bilgisayarın düello hamlesi: en değerli kelimeleri açar; açamıyorsa taş değiştirir ya da pas geçer. */
export function duelBotStep(dict: Dictionary, state: GameState, level: BotLevel = "orta"): GameState {
  const p = state.players[state.current];
  const maxWords = BOT_PROFILES[level].maxOpenWords;
  const words = bestDuelPlay(vocabularyFor(dict, level), p.rack, maxWords);
  if (words) {
    let rest = p.rack.slice();
    const specs: WordSpec[] = [];
    for (const w of words) {
      const spec = specFor(w, rest);
      if (!spec) break;
      specs.push(spec);
      const used = new Set(spec.tileIds);
      rest = rest.filter((t) => !used.has(t.id));
    }
    if (specs.length) {
      try {
        return duelOpen(dict, state, specs);
      } catch {
        /* sözlük dışı (yalnızca 2 harf kısıtı vb.): değiştir/pas */
      }
    }
  }
  // Kelime yok: en değerli (nadir) 7 harfi değiştir, deste yetmezse pas
  const n = Math.min(7, state.deck.length);
  if (n > 0) {
    const swap = p.rack.filter((t) => t.letter !== null).sort((a, b) => letterValue(b.letter!) - letterValue(a.letter!)).slice(0, n).map((t) => t.id);
    if (swap.length) return duelExchange(state, swap);
  }
  return duelPass(state);
}
