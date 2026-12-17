/**
 * Word 101: iki kişilik, süresiz puan oyunu. Kendi destesi vardır (Word Okey'in taşları değişmez).
 *
 * Kurallar (sürüm 2):
 * - Deste: Türkçede 74 harf (C dahil) + 2 joker = 76 taş (DUEL_TILE_COUNTS_TR); diğer dillerde oyunun destesi.
 * - Her oyuncuya 19 taş dağıtılır, destede 38 taş kalır; ilk başlayan da taş çekerek başlar.
 * - Sırası gelen önce desteden bir taş çeker ya da rakibin en son attığı taşı alır; sonra kelime
 *   açabilir, yerdeki kelimelere harf işleyebilir; bir taş atınca sıra rakibe geçer.
 * - El açma: ilk açışta kelimelerin toplamı en az DUEL_OPEN_NEED (101); eli açmayan işlek yapamaz.
 *   Kelimeler en az 3 harfli. Açılan taşların yerine taş verilmez: taş yalnızca çekilerek gelir.
 * - Her taş kendi değeriyle (harfin sırası) hanesine yazılır.
 * - Oyun, bir oyuncu ıstakasını bitirince ya da deste bitip iki oyuncu arka arkaya pas geçince biter.
 *   Istakada kalan taşların toplamı yere açtığı puandan düşülür; en çok puanı toplayan kazanır.
 * Sürüm 1 (eski, yarım kalan düellolar): 14 taş, açılan taş kadar taş gelir, kalan taşlar düşülmez.
 */
import { Dictionary, MIN_PLAY_LENGTH } from "./dictionary";
import { GameError, GameState, PlacedTile, WordSpec, assertSameLetter, buildWord, newGame, nextIndex, placedValue, refillDeck, wordString } from "./engine";
import { BOT_PROFILES, BotLevel, alphaKeepIds, bestAlphaRun, candidateWords, findExtension, jokersNeeded, planOpening, planOpeningRunFirst, poolOf, specFor, vocabularyFor } from "./bot";
import { DictWord } from "./dictionary";
import { gameLang, letterValue } from "./lang";
import { Letter, Tile, makeRng, shuffle, tilePenalty, COLORS, createTileSet, isVowel } from "./tiles";

export const DUEL_HAND = 14;
/** Düelloda kelimeler en az 2 harfli olur (kullanıcı isteği: 2 harfli kelimeler bütün masalarda geçerli). */
export const DUEL_MIN_WORD = 2;
/** Düelloda eli açmak için gereken en az puan. */
export const DUEL_OPEN_NEED = 101;
/** Bu düellonun açma eşiği (kural gelmeden başlamış eski düellolarda 0: eşik yok). */
export const duelNeedOf = (s: GameState) => s.openNeed ?? 0;
/** Oyuncu işlek yapabilir mi (eli açtı ya da bu düelloda açma kuralı yok)? */
export const duelCanExtend = (s: GameState, i: number) => !!s.players[i].opened || !duelNeedOf(s);
/** Deste bitmeden oyunu bitiren arka arkaya pas/değiştir sayısı (iki oyuncu ikişer kez). */
export const DUEL_STALL_PASSES = 4;
/** Bilgisayar eli en erken kaçıncı sırasında açar (insana benzesin diye; açabilse de bekler). */
export const DUEL_BOT_OPEN_TURN: Record<BotLevel, number> = { kolay: 4, orta: 3, zor: 2, usta: 2 };
/** Bilgisayar bu sırada eli açabilir mi (açtıysa ya da bekleme süresi dolduysa)? */
const botMayOpen = (state: GameState, level: BotLevel) =>
  !!state.players[state.current].opened || (state.turnsDone?.[state.current] ?? 0) + 1 >= (DUEL_BOT_OPEN_TURN[level] ?? 3);

const clone = (s: GameState): GameState => structuredClone(s);

/**
 * Düello destesi (Türkçe): 74 harf (29 harfin hepsi, C dahil) + 2 joker = 76 taş.
 * Alfabe per'i (ABCÇDEF) için A–F harflerinden en az 2'şer taş var: C 2 ve F 2 eklendi, karşılığında
 * V, Ş ve Z birer azaldı (toplam 74 kaldı; kullanıcının onayıyla).
 */
export const DUEL_TILE_COUNTS_TR: Partial<Record<Letter, number>> = {
  A: 5, B: 2, C: 2, Ç: 2, D: 4, E: 5, F: 2, G: 2, Ğ: 1, H: 2, I: 2, İ: 3, J: 1, K: 4, L: 4,
  M: 4, N: 4, O: 3, Ö: 1, P: 1, R: 3, S: 3, Ş: 1, T: 4, U: 3, Ü: 1, V: 1, Y: 3, Z: 1,
} as Partial<Record<Letter, number>>;
export const DUEL_JOKERS = 2;
/** Düelloda dağıtılan taş: herkese 19 (ilk başlayan da önce taş çeker). */
export const DUEL_DEAL = 19;

/** Düello taş seti: Türkçede düelloya özel deste, diğer dillerde oyunun destesi. */
export function createDuelTileSet(): Tile[] {
  const { code, alphabet } = gameLang();
  if (code !== "tr") return createTileSet();
  const tiles: Tile[] = [];
  let id = 0;
  let c = 0;
  for (const letter of alphabet) {
    for (let i = 0; i < (DUEL_TILE_COUNTS_TR[letter as Letter] ?? 0); i++) tiles.push({ id: id++, letter: letter as Letter, color: COLORS[c++ % 4] });
  }
  for (let i = 0; i < DUEL_JOKERS; i++) tiles.push({ id: id++, letter: null, color: COLORS[i % 4] });
  return tiles;
}

/** Yeni düello: düello destesi karılır, herkese 19 taş; ilk başlayan da önce taş çeker. */
export function newDuel(names: [string, string], bots: [boolean, boolean], seed: number, minWord = DUEL_MIN_WORD): GameState {
  // En kısa kelime: Masa 1'de 2 harf; Masa 2'de 3 harf (masa ayarından gelir)
  const s = newGame(names, bots, 1, seed, minWord, DUEL_OPEN_NEED);
  const tiles = shuffle(createDuelTileSet(), makeRng(seed * 1000 + 77));
  s.players.forEach((p) => (p.rack = tiles.splice(0, DUEL_DEAL)));
  s.deck = tiles;
  s.duel = true;
  s.duelV = 2;
  // İlk başlayan da oyuna desteden taş çekerek başlar (Türkçe destede 76 = 19 + 19 + 38)
  s.drew = false;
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
  state.turnOpens = 0;
  state.drew = false;
  state.turnAt = Date.now();
  // Deste bittiyse yerdeki taşlar (bir kez) karıştırılıp yeni deste olur; yine biterse oyun berabere biter (giriş iade)
  if (!state.deck.length && !refillDeck(state)) return endDuel(state, true);
  return state;
}

/**
 * Yere koyduğu taş sayısı kadar desteden taş verir (hemen). Eli ilk açtığı kelimeler için
 * taş gelmez (oyun çabuk bitmesin); ıstaka 14'e tamamlanmaz.
 */
function give(state: GameState, i: number, n: number) {
  const p = state.players[i];
  for (let k = 0; k < n && (state.deck.length || refillDeck(state)); k++) p.rack.push(state.deck.pop()!);
}

/**
 * Oyun sonu: en çok puanı toplayan kazanır (eşitlikte kazanan yok, berabere).
 * deckOut: deste karıştırıldıktan sonra yine bitti ve kimse bitiremedi: kazanan yok, girişler iade.
 */
function endDuel(state: GameState, deckOut = false): GameState {
  // Sürüm 2: ıstakada kalan taşların toplamı yere açılan puandan düşülür
  const laid = state.players.map((p) => p.points ?? 0);
  const rackPts = state.players.map((p) => (state.duelV === 2 ? p.rack.reduce((n, t) => n + tilePenalty(t), 0) : 0));
  const scores = laid.map((v, i) => v - rackPts[i]);
  const max = Math.max(...scores);
  const top = scores.flatMap((v, i) => (v === max ? [i] : []));
  const winner = !deckOut && top.length === 1 ? top[0] : null;
  state.history.push(scores);
  (state.results ??= []).push({ winner, colorWin: null });
  state.lastResult = { winner, colorWin: null, scores, laidPoints: laid, rackPoints: rackPts, bonus: 0, reason: deckOut ? "deckEmpty" : "finished" };
  state.phase = "gameOver";
  state.log.push(deckOut ? { k: "deckEmpty" } : winner === null ? { k: "duelTie" } : { k: "duelWon", p: { name: state.players[winner].name, n: scores[winner] } });
  return state;
}

/** Eli Aç: ıstakadaki kelimeler yere açılır, değerleri haneye yazılır, yerine taş gelmez (eski sürüm 1 oyunlarda koyduğu kadar taş gelir). */
export function duelOpen(dict: Dictionary, prev: GameState, specs: WordSpec[]): GameState {
  if (!prev.duel || prev.phase !== "play") throw new GameError("notNow");
  if (!specs.length) throw new GameError("chooseWords");
  mustHaveDrawn(prev);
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
  state.turnOpens = (state.turnOpens ?? 0) + 1;
  if (!first && state.duelV !== 2) give(state, i, all.length);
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
  mustHaveDrawn(prev);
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
  assertSameLetter(tiles);
  if (!dict.has(w)) throw new GameError("notInDict", { word: w });
  const before = wordString(target.tiles);
  p.rack = p.rack.filter((t) => !ids.has(t.id));
  if (state.duelV !== 2) give(state, i, ids.size);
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

/** Sürüm 2: kelime açmadan/işlemeden önce taş çekilir (deste bittiyse çekmeden oynanır). */
function mustHaveDrawn(s: GameState) {
  if (s.duelV === 2 && !s.drew && s.deck.length) throw new GameError("duelDrawFirst");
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
  if (state.passes >= DUEL_STALL_PASSES) return endDuel(state);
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
  // Alfabe per'i önce (açarken de, açtıktan sonra da)
  if (!p.opened) return planOpeningRunFirst(vocab, p.rack, profile.maxOpenWords, profile.openStyle, duelNeedOf(state));
  const words: string[] = [];
  let rest = p.rack.slice();
  const run = bestAlphaRun(rest);
  const runSpec = run && specFor(run, rest);
  if (runSpec) {
    words.push(run);
    rest = rest.filter((t) => !runSpec.tileIds.includes(t.id));
  }
  // Dağarcık sıklık sırasında: en bilinen kelime önce
  const cands = candidateWords(vocab, rest).slice(0, 40);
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
  const mayOpen = botMayOpen(state, level);
  // Sürüm 2: sıra başında önce taş alınır: rakibin attığı taş açmaya yarıyorsa onu, yoksa desteden
  if (state.duelV === 2 && !state.drew && state.deck.length) {
    const top = state.discards[nextIndex(state, state.current)].at(-1);
    if (top && mayOpen && !p.opened) {
      const took = duelTake(state);
      if (canOpenNow(dict, took, level)) return took;
    }
    return duelDraw(state);
  }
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
  const words = (state.turnOpens ?? 0) < 1 ? duelPlan(dict, state, level) : null;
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
  // Taş çektiyse bir taş atar: bulduğu kelimelerin taşlarını ve sesli harfleri tutar; joker atılmaz (discardChoice)
  // A'dan başlayan dizinin (AB, ABC…) taşları da tutulur: alfabe per'i önceliği
  if (state.drew) return duelDiscard(state, discardChoice(p, new Set([...keep, ...alphaKeepIds(p.rack)])));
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

export { isVowel };

/**
 * Atılacak taş: önce bulunan kelimelerin taşları korunur, joker hiç atılmaz.
 * Sesli harfler (A, E, İ …) korunur; ıstakada sesli harf yarıdan fazlaysa fazlası atılabilir.
 * Aynı harften birden çok olan taş önce gider. Bunlar eşitse eli açarken düşük değerli,
 * açtıktan sonra değerli (oyun sonunda puandan düşülecek) harf atılır.
 */
export function discardChoice(p: GameState["players"][number], keep: Set<number>): number {
  const opening = !p.opened && keep.size > 0;
  const letters = p.rack.filter((t) => t.letter !== null);
  const vowels = letters.filter((t) => isVowel(t.letter!)).length;
  const tooManyVowels = vowels * 2 > letters.length;
  const same = (l: string) => letters.filter((t) => t.letter === l).length;
  const worth = (x: Tile) => (isVowel(x.letter!) && !tooManyVowels ? 100 : 0) - (same(x.letter!) > 1 ? 10 : 0);
  const pick = (list: Tile[]) => list.slice().sort((a, b) => worth(a) - worth(b) || (opening ? 1 : -1) * (letterValue(a.letter!) - letterValue(b.letter!)))[0];
  const free = letters.filter((t) => !keep.has(t.id));
  return (pick(free) ?? pick(letters) ?? p.rack[p.rack.length - 1]).id;
}

/** Süre/hata durumunda otomatik düello hamlesi: işlek yaptıysa bitirir, yoksa çekip son taşı atar ya da pas geçer. */
export function duelAutoMove(state: GameState): GameState {
  if (!state.duel || state.phase !== "play") return state;
  if (state.drew) return duelDiscard(state, state.players[state.current].rack.at(-1)!.id);
  if (state.turnPlays) return duelEndTurn(state);
  if (state.deck.length) { const s = duelDraw(state); return duelDiscard(s, s.players[s.current].rack.at(-1)!.id); }
  return duelPass(state);
}
