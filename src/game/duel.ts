/**
 * Kelime Düellosu: iki kişilik, süresiz puan oyunu (Word Okey taşları ve ıstakasıyla).
 *
 * - Herkese 14 taş dağıtılır.
 * - İşlek: sırası gelen oyuncu yerdeki (kendi ya da rakibin) kelimelerin başına/sonuna harf
 *   ekleyebilir; işlediği harflerin değeri kendi hanesine yazılır. İşledikten sonra kelime de
 *   açabilir; sırayı Eli Aç ya da "Bitir" bitirir (pas sayılmaz).
 * - El açma: oyuncunun ilk Eli Aç'ında kelimelerin toplamı en az DUEL_OPEN_NEED (101) olmalı;
 *   eli açmayan işlek yapamaz. Açtıktan sonra tek kelime de açılabilir.
 * - Sırası gelen oyuncu ıstakasında kelimelerini dizer ve "Eli Aç" der: kelimeler yere açılır,
 *   değerleri (harflerin alfabedeki sırası) oyuncunun hanesine yazılır; 101 şartı yoktur.
 *   Açtığı taş kadar desteden çeker (ıstaka yine 14 olur) ve sıra rakibe geçer.
 * - Kelime açmayan oyuncu desteden bir taş çeker ya da rakibin en son attığı taşı alır (onunla da
 *   açabilir), sonra bir taş atar; taşı atınca sıra rakibe geçer. Taşı atarken ıstaka 14'ün
 *   altına indiyse (çektikten sonra kelime açtıysa) desteden 14'e tamamlanır.
 * - Deste bitince çekilecek taş kalmaz: oyun, bir oyuncu ıstakasını bitirene ya da iki oyuncu
 *   arka arkaya pas geçene kadar sürer. En çok puanı toplayan kazanır; eşitse berabere.
 */
import { Dictionary, MIN_PLAY_LENGTH } from "./dictionary";
import { GameError, GameState, PlacedTile, WordSpec, buildWord, newGame, nextIndex, placedValue, wordString } from "./engine";
import { BOT_PROFILES, BotLevel, candidateWords, findExtension, jokersNeeded, planOpening, poolOf, specFor, vocabularyFor } from "./bot";
import { DictWord } from "./dictionary";
import { letterValue } from "./lang";
import { DUEL_MOVE_HOURS } from "../economy/config";

export const DUEL_HAND = 14;
/** Düelloda kelimeler en az 3 harfli olur (2 harfli kelime açılamaz). */
export const DUEL_MIN_WORD = 3;
/** Düelloda eli açmak için gereken en az puan. */
export const DUEL_OPEN_NEED = 101;
/** Bu düellonun açma eşiği (kural gelmeden başlamış eski düellolarda 0: eşik yok). */
export const duelNeedOf = (s: GameState) => s.openNeed ?? 0;
/** Oyuncu işlek yapabilir mi (eli açtı ya da bu düelloda açma kuralı yok)? */
export const duelCanExtend = (s: GameState, i: number) => !!s.players[i].opened || !duelNeedOf(s);
/** Deste bitmeden oyunu bitiren arka arkaya pas/değiştir sayısı (iki oyuncu ikişer kez). */
export const DUEL_STALL_PASSES = 4;
/** Bilgisayar eli en erken kaçıncı sırasında açar (insana benzesin diye; açabilse de bekler). */
export const DUEL_BOT_OPEN_TURN: Record<BotLevel, number> = { kolay: 4, orta: 3, zor: 2 };
/** Bilgisayar bu sırada eli açabilir mi (açtıysa ya da bekleme süresi dolduysa)? */
const botMayOpen = (state: GameState, level: BotLevel) =>
  !!state.players[state.current].opened || (state.turnsDone?.[state.current] ?? 0) + 1 >= (DUEL_BOT_OPEN_TURN[level] ?? 3);

const clone = (s: GameState): GameState => structuredClone(s);

/** Yeni düello: iki oyuncuya 14'er taş (başlayana fazladan taş verilmez). */
export function newDuel(names: [string, string], bots: [boolean, boolean], seed: number): GameState {
  const s = newGame(names, bots, 1, seed, DUEL_MIN_WORD, DUEL_OPEN_NEED);
  for (const p of s.players) while (p.rack.length > DUEL_HAND) s.deck.unshift(p.rack.pop()!);
  s.duel = true;
  // Eşik oyunda açıkça saklanır (101 motorun varsayılanıdır, saklanmazsa eski düello sayılıp eşiksiz kalırdı)
  s.openNeed = DUEL_OPEN_NEED;
  s.passes = 0;
  s.turnAt = Date.now();
  s.phase = "play";
  return s;
}

function nextTurn(state: GameState): GameState {
  const done = (state.turnsDone ??= state.players.map(() => 0));
  done[state.current] = (done[state.current] ?? 0) + 1;
  state.current = nextIndex(state, state.current);
  state.phase = "play";
  state.turnPlays = 0;
  state.drew = false;
  state.turnAt = Date.now();
  return state;
}

/**
 * Yere koyduğu taş sayısı kadar desteden taş verir (hemen). Eli ilk açtığı kelimeler için
 * taş gelmez (oyun çabuk bitmesin); ıstaka 14'e tamamlanmaz.
 */
function give(state: GameState, i: number, n: number) {
  const p = state.players[i];
  for (let k = 0; k < n && state.deck.length; k++) p.rack.push(state.deck.pop()!);
}

/** Oyun sonu: en çok puanı toplayan kazanır (eşitlikte kazanan yok, berabere). */
function endDuel(state: GameState, forced?: number): GameState {
  const scores = state.players.map((p) => p.points ?? 0);
  const max = Math.max(...scores);
  const top = scores.flatMap((v, i) => (v === max ? [i] : []));
  const winner = forced ?? (top.length === 1 ? top[0] : null);
  state.history.push(scores);
  (state.results ??= []).push({ winner, colorWin: null });
  state.lastResult = { winner, colorWin: null, scores, laidPoints: scores, rackPoints: scores.map(() => 0), bonus: 0, reason: forced !== undefined ? "timeout" : "finished" };
  state.phase = "gameOver";
  if (forced !== undefined) state.log.push({ k: "duelTimeout", p: { name: state.players[state.current].name, h: DUEL_MOVE_HOURS } });
  state.log.push(winner === null ? { k: "duelTie" } : { k: "duelWon", p: { name: state.players[winner].name, n: scores[winner] } });
  return state;
}

/** Hamle süresi (36 saat) dolduysa sırası gelen oyuncu kaybeder, rakibi kazanır. Süre dolmadıysa aynı durum döner. */
export function duelCheckTimeout(state: GameState, now = Date.now(), start = state.turnAt, winner?: number): GameState {
  if (!state.duel || state.phase !== "play" || !start) return state;
  if (now - start < DUEL_MOVE_HOURS * 3600_000) return state;
  const s = clone(state);
  return endDuel(s, winner ?? nextIndex(s, s.current));
}
/** Hamle için kalan süre (ms); süre yoksa null. */
export const duelTimeLeft = (state: GameState, now = Date.now()) =>
  state.duel && state.turnAt && state.phase === "play" ? Math.max(0, state.turnAt + DUEL_MOVE_HOURS * 3600_000 - now) : null;

/** Eli Aç: ıstakadaki kelimeler yere açılır, değerleri haneye yazılır, koyduğu taş kadar taş gelir (ilk açılışta gelmez). */
export function duelOpen(dict: Dictionary, prev: GameState, specs: WordSpec[]): GameState {
  if (!prev.duel || prev.phase !== "play") throw new GameError("notNow");
  if (!specs.length) throw new GameError("chooseWords");
  const state = clone(prev);
  const i = state.current;
  const p = state.players[i];
  const all = specs.flatMap((s) => s.tileIds);
  if (new Set(all).size !== all.length) throw new GameError("tileInTwoWords");
  const words = specs.map((s) => buildWord(dict, p.rack, s, state.minWord));
  const sum = words.reduce((n, w) => n + placedValue(w), 0);
  if (!p.opened && sum < duelNeedOf(state)) throw new GameError("duelOpenNeeds", { need: duelNeedOf(state), total: sum });
  // İlk açılış: açılan taşlar için desteden taş gelmez (sonraki hamlelerde kullanılan kadar gelir)
  const first = !p.opened && !!duelNeedOf(state);
  p.opened = true;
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
  state.passes = 0;
  if (!first) give(state, i, all.length);
  if (p.rack.length === 0) return endDuel(state);
  // Taş çektiyse sıra bir taş atınca geçer
  if (state.drew) {
    state.turnPlays = (state.turnPlays ?? 0) + 1;
    return state;
  }
  return nextTurn(state);
}

/** İşlek: yerdeki kelimenin başına/sonuna harf ekler; eklenen harflerin değeri işleyenin hanesine yazılır. */
export function duelExtend(dict: Dictionary, prev: GameState, wordId: number, side: "start" | "end", spec: WordSpec): GameState {
  if (!prev.duel || prev.phase !== "play") throw new GameError("notNow");
  if (!spec.tileIds.length) throw new GameError("chooseTileToAdd");
  const state = clone(prev);
  const i = state.current;
  const p = state.players[i];
  if (!duelCanExtend(state, i)) throw new GameError("mustOpenFirst", { need: duelNeedOf(state) });
  const target = state.table.find((w) => w.id === wordId);
  if (!target) throw new GameError("wordNotFound");
  const ids = new Set(spec.tileIds);
  if (ids.size !== spec.tileIds.length) throw new GameError("tileInTwoWords");
  let j = 0;
  const added: PlacedTile[] = spec.tileIds.map((id) => {
    const tile = p.rack.find((t) => t.id === id);
    if (!tile) throw new GameError("notNow");
    const letter = tile.letter ?? spec.jokerLetters?.[j++];
    if (!letter) throw new GameError("chooseJoker");
    return { tile, letter };
  });
  const tiles = side === "start" ? [...added, ...target.tiles] : [...target.tiles, ...added];
  const w = wordString(tiles);
  if (!dict.has(w)) throw new GameError("notInDict", { word: w });
  const before = wordString(target.tiles);
  p.rack = p.rack.filter((t) => !ids.has(t.id));
  give(state, i, ids.size);
  target.tiles = tiles;
  p.laid.push(...added.map((x) => x.tile));
  const gain = placedValue(added);
  p.points = (p.points ?? 0) + gain;
  state.turnPlays = (state.turnPlays ?? 0) + 1;
  state.passes = 0;
  state.log.push({ k: "duelExtended", p: { name: p.name, from: before, to: w, n: gain } });
  // Istaka boşaldıysa (deste de bittiyse) sıra kendiliğinden biter
  return p.rack.length === 0 ? finishTurn(state) : state;
}

/** İşlek yaptıktan sonra sırayı bitirir (pas sayılmaz). */
function finishTurn(state: GameState): GameState {
  const i = state.current;
  state.passes = 0;
  if (state.players[i].rack.length === 0) return endDuel(state);
  return nextTurn(state);
}
export function duelEndTurn(prev: GameState): GameState {
  if (!prev.duel || prev.phase !== "play" || !prev.turnPlays) throw new GameError("notNow");
  if (prev.drew) throw new GameError("duelDiscardFirst");
  return finishTurn(clone(prev));
}

/** Desteden bir taş çeker (sırada kelime açmadıysa); sonra bir taş atılınca sıra geçer. */
export function duelDraw(prev: GameState): GameState {
  if (!prev.duel || prev.phase !== "play" || prev.drew || prev.turnPlays) throw new GameError("notNow");
  if (!prev.deck.length) throw new GameError("duelDeckEmpty");
  const state = clone(prev);
  const p = state.players[state.current];
  p.rack.push(state.deck.pop()!);
  state.drew = true;
  state.log.push({ k: "duelDrew", p: { name: p.name } });
  return state;
}

/** Desteden çekmek yerine rakibin en son attığı taşı alır; sonra bir taş atılınca sıra geçer. */
export function duelTake(prev: GameState): GameState {
  if (!prev.duel || prev.phase !== "play" || prev.drew || prev.turnPlays) throw new GameError("notNow");
  const state = clone(prev);
  const pile = state.discards[nextIndex(state, state.current)];
  const tile = pile.pop();
  if (!tile) throw new GameError("noTileToTake");
  const p = state.players[state.current];
  p.rack.push(tile);
  state.drew = true;
  state.log.push({ k: "duelTook", p: { name: p.name, letter: tile.letter ?? "★" } });
  return state;
}

/** Taş atar (önce taş çekilmiş/alınmış olmalı): taş yere atılır (rakip alabilir), ıstaka 14'ün altındaysa tamamlanır, sıra geçer. */
export function duelDiscard(prev: GameState, tileId: number): GameState {
  if (!prev.duel || prev.phase !== "play") throw new GameError("notNow");
  if (!prev.drew) throw new GameError("duelDrawFirst");
  const state = clone(prev);
  const i = state.current;
  const p = state.players[i];
  const tile = p.rack.find((t) => t.id === tileId);
  if (!tile) throw new GameError("chooseDiscard");
  p.rack = p.rack.filter((t) => t.id !== tileId);
  state.discards[i].push(tile);
  state.log.push({ k: "duelDiscarded", p: { name: p.name, letter: tile.letter ?? "★" } });
  if (p.rack.length === 0) return endDuel(state);
  return nextTurn(state);
}

function afterPass(state: GameState): GameState {
  state.passes = (state.passes ?? 0) + 1;
  if ((state.deck.length === 0 && state.passes >= state.players.length) || state.passes >= DUEL_STALL_PASSES) return endDuel(state);
  return nextTurn(state);
}

/**
 * Oyuncunun elindeki taşlarla yapabileceği bir hamle var mı (bütün sözlükle): kelime açma
 * (açmadıysa eşiği karşılayan takım) ya da yerdeki bir kelimeye harf işleme.
 * Deste bitince "yapacak hamlen kalmadı, Pas'a bas" uyarısı için.
 */
export function duelHasMove(dict: Dictionary, state: GameState, i: number): boolean {
  const p = state.players[i];
  if (!p.rack.length) return false;
  const min = Math.max(MIN_PLAY_LENGTH, state.minWord ?? 0);
  if (duelCanExtend(state, i) && findExtension(dict, state, p.rack, 2, 0)) return true;
  if (p.opened || !duelNeedOf(state)) return candidateWords(dict.entries, p.rack).some((w) => w.len >= min && !!specFor(w.word, p.rack));
  return !!planOpening(min > MIN_PLAY_LENGTH ? dict.entries.filter((w) => w.len >= min) : dict.entries, p.rack, 5, "cok", duelNeedOf(state));
}

/** Pas (yalnızca deste bitince; destede taş varken önce taş çekilir): sıra rakibe geçer. */
export function duelPass(prev: GameState): GameState {
  if (!prev.duel || prev.phase !== "play") throw new GameError("notNow");
  if (prev.turnPlays) return duelEndTurn(prev);
  if (prev.drew || prev.deck.length) throw new GameError("duelDrawFirst");
  const state = clone(prev);
  state.log.push({ k: "duelPassed", p: { name: state.players[state.current].name } });
  return afterPass(state);
}

/**
 * Bilgisayarın açacağı kelimeler, Word Okey masalarındaki bilgisayarla aynı yöntemle:
 * - El açarken: seviyesinin kelime dağarcığındaki (en bilinen 1500 / 4000 / 10000 kelime) kelimelerle
 *   açma şartını en az taşla karşılayan takım (en yüksek puanlı takım aranmaz).
 * - Açtıktan sonra: sırada seviyesine göre bir (zorda iki) kelime, en bilinen önce.
 */
export function duelPlan(dict: Dictionary, state: GameState, level: BotLevel): string[] | null {
  const p = state.players[state.current];
  const profile = BOT_PROFILES[level];
  const vocab = vocabularyFor(dict, level, state.minWord ?? 0);
  if (!p.opened) return planOpening(vocab, p.rack, profile.maxOpenWords, profile.openStyle, duelNeedOf(state));
  // Dağarcık sıklık sırasında: en bilinen kelime önce
  const cands = candidateWords(vocab, p.rack).slice(0, 40);
  const words: string[] = [];
  let rest = p.rack.slice();
  for (const w of cands) {
    if (words.length >= profile.playsPerTurn) break;
    const spec = specFor(w.word, rest);
    if (!spec) continue;
    words.push(w.word);
    const used = new Set(spec.tileIds);
    rest = rest.filter((t) => !used.has(t.id));
  }
  return words.length ? words : null;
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

/** Bilgisayarın düello hamlesi: en değerli kelimeleri açar; açamıyorsa desteden çeker, çektiği taşla açmayı dener, sonra bir taş atar. */
export function duelBotStep(dict: Dictionary, state: GameState, level: BotLevel = "orta"): GameState {
  const p = state.players[state.current];
  const profile = BOT_PROFILES[level];
  // Önce işlek (seviyeye göre sırada birkaç tane)
  if (duelCanExtend(state, state.current) && (state.turnPlays ?? 0) < 1 + profile.extraExtends) {
    const ext = findExtension(dict, state, p.rack, profile.extendMaxTiles, 0);
    if (ext) {
      try {
        return duelExtend(dict, state, ext.wordId, ext.side, { tileIds: ext.tileIds, jokerLetters: [] });
      } catch {
        /* geçersizse kelime açmaya geç */
      }
    }
  }
  const mayOpen = botMayOpen(state, level);
  const words = duelPlan(dict, state, level);
  let keep = new Set<number>();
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
    keep = new Set(specs.flatMap((s) => s.tileIds));
    if (specs.length && mayOpen) {
      try {
        return duelOpen(dict, state, specs);
      } catch {
        /* açma eşiğine yetmiyor ya da sözlük dışı: değiştir/pas */
      }
    }
  }
  // Taş çektiyse bir taş atar: bulduğu kelimelerin taşlarını tutar; eli açarken düşük değerli,
  // açtıysa değerli (zor kullanılan) harfi atar; joker atılmaz
  if (state.drew) return duelDiscard(state, discardChoice(p, keep));
  // İşlek yaptıysa sırayı bitirir
  if (state.turnPlays) return duelEndTurn(state);
  // Kelime yok: rakibin attığı taş açmaya yarıyorsa onu alır, yoksa desteden çeker; deste bittiyse pas
  const top = state.discards[nextIndex(state, state.current)].at(-1);
  if (top && mayOpen) {
    const took = duelTake(state);
    if (canOpenNow(dict, took, level)) return took;
  }
  if (state.deck.length) return duelDraw(state);
  return duelPass(state);
}

/** Bu ıstakayla bilgisayar şimdi kelime açabilir mi? */
function canOpenNow(dict: Dictionary, state: GameState, level: BotLevel): boolean {
  const p = state.players[state.current];
  const words = duelPlan(dict, state, level);
  if (!words) return false;
  let rest = p.rack.slice();
  const specs: WordSpec[] = [];
  for (const w of words) {
    const spec = specFor(w, rest);
    if (!spec) break;
    specs.push(spec);
    const used = new Set(spec.tileIds);
    rest = rest.filter((t) => !used.has(t.id));
  }
  if (!specs.length) return false;
  try { duelOpen(dict, state, specs); return true; } catch { return false; }
}

function discardChoice(p: GameState["players"][number], keep: Set<number>): number {
  const opening = !p.opened && keep.size > 0;
  const pick = (list: typeof p.rack) => list.slice().sort((a, b) => (opening ? 1 : -1) * (letterValue(a.letter!) - letterValue(b.letter!)))[0];
  const free = p.rack.filter((t) => t.letter !== null && !keep.has(t.id));
  const any = p.rack.filter((t) => t.letter !== null);
  return (pick(free) ?? pick(any) ?? p.rack[p.rack.length - 1]).id;
}

/** Süre/hata durumunda otomatik düello hamlesi: işlek yaptıysa bitirir, yoksa çekip son taşı atar ya da pas geçer. */
export function duelAutoMove(state: GameState): GameState {
  if (!state.duel || state.phase !== "play") return state;
  if (state.drew) return duelDiscard(state, state.players[state.current].rack.at(-1)!.id);
  if (state.turnPlays) return duelEndTurn(state);
  if (state.deck.length) { const s = duelDraw(state); return duelDiscard(s, s.players[s.current].rack.at(-1)!.id); }
  return duelPass(state);
}
