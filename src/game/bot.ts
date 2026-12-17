import { ALPHA_RUN_MAX, ALPHA_RUN_MIN, DictWord, Dictionary } from "./dictionary";
import { openNeedOf,
  GameState,
  RULES,
  WordSpec,
  discardTile,
  drawFromDeck,
  drawFromDiscard,
  extendWord,
  layWord,
  openHand,
  sameLetterProblem,
  takeableDiscard,
  wordString,
} from "./engine";
import { Letter, Tile, alphabet, isVowel, letterIndex, letterValue, tilePenalty } from "./tiles";

export type BotLevel = "kolay" | "orta" | "zor" | "usta";

export interface BotProfile {
  /** Botun bildiği yaygın kelime sayısı. */
  vocabulary: number;
  /**
   * Bilgisayarın kurduğu en uzun kelime (harf). İnsanlar çoğunlukla kısa, bilindik kelimeler
   * kurar; bilgisayar da öyle oynasın, oyun çabuk bitmesin.
   */
  maxWordLen: number;
  /** Açılışta en fazla kaç kelime kullanır. */
  maxOpenWords: number;
  /** Bir turda en fazla kaç açma/koyma/işleme yapar. */
  playsPerTurn: number;
  /** "az": açılış eşiğine kısa kelimelerle, en az taşla ulaşır; "cok": açılışta olabildiğince çok taş indirir. */
  openStyle: "az" | "cok";
  /** Bilgisayarın kendine koyduğu açma eşiği (kuraldaki eşikten yüksek olabilir; oyuncular için kural değişmez). */
  openThreshold?: number;
  /** Bilgisayar en erken kaçıncı turda elini açar (1 = ilk tur). */
  openFromRound?: number;
  /** Kelime koyma hakkı bittikten sonra aynı turda yapabileceği ek işleme sayısı. */
  extraExtends: number;
  /** Bir işlemede en fazla kaç harf ekler (1: tek harf, 2: iki harfe kadar). */
  extendMaxTiles: number;
  /**
   * Gerçek oyuncunun olduğu masada bilgisayar bu turdan önce eli bitirmez
   * (ıstakasında en az bir taş fazla tutar): oyun çabuk bitmesin, oyuncu da kelime kurabilsin.
   */
}

export const BOT_PROFILES: Record<BotLevel, BotProfile> = {
  // Bilgisayar elini hemen açmasın diye bekler: oyunlar çok çabuk bitmesin, oyuncu da kelime arayabilsin.
  // (Ölçüm: orta seviyede 4. turdan önce açmamak bir eli 4,7 turdan 7,5 tura uzatır.)
  // İşleme: bilgisayar yerdeki kelimelere harf eklemeyi yeni kelime koymaktan önce dener ve
  // kelime hakkı bitse de ek işleme yapabilir. Bitirme geciktirilmez: bilgisayar da gerçek oyuncu
  // gibi bitirebildiği an bitirir (bitirme turları eşit; simülasyon: tests/economy-sim.test.ts).
  // Kelimeler insanlar gibi: sık kullanılan, kısa kelimeler (kolay en çok 4, orta/zor 5 harf), açılış
  // 3 harfli kelimelerle; işlemede tek harf. Ölçüm (insan benzeri rakibe karşı): bilgisayar kelimeleri
  // ortalama 5,1 harften 3,9 harfe indi, 6+ harf %33'ten %0'a; 4 kişilik oyun 6,4 turdan 7 tura uzadı.
  kolay: { vocabulary: 1500, maxWordLen: 4, maxOpenWords: 2, playsPerTurn: 1, openStyle: "az", openFromRound: 5, extraExtends: 1, extendMaxTiles: 1 },
  orta: { vocabulary: 4000, maxWordLen: 5, maxOpenWords: 3, playsPerTurn: 1, openStyle: "az", openFromRound: 4, extraExtends: 1, extendMaxTiles: 1 },
  zor: { vocabulary: 10000, maxWordLen: 5, maxOpenWords: 3, playsPerTurn: 1, openStyle: "az", openFromRound: 4, extraExtends: 1, extendMaxTiles: 1 },
  // Usta (Word 101 Masa 2): geniş dağarcık, 7 harfe kadar kelime, turda iki kelime ve iki harfe kadar işleme
  usta: { vocabulary: 30000, maxWordLen: 7, maxOpenWords: 4, playsPerTurn: 2, openStyle: "az", openFromRound: 4, extraExtends: 2, extendMaxTiles: 2 },
};

const vocabCache = new WeakMap<Dictionary, Map<string, DictWord[]>>();

/** Bilgisayarın bildiği kelimeler (seviyesine göre); minWord: masanın en kısa kelime kuralı (Çarli, Sosyete, Düello: 3). */
export function vocabularyFor(dict: Dictionary, level: BotLevel, minWord = 0): DictWord[] {
  let m = vocabCache.get(dict);
  if (!m) vocabCache.set(dict, (m = new Map()));
  const key = `${level}:${minWord}`;
  let v = m.get(key);
  if (!v) {
    const pr = BOT_PROFILES[level];
    m.set(key, (v = dict.entries.slice(0, pr.vocabulary + dict.sameCount).filter((w) => w.len <= pr.maxWordLen && w.len >= minWord)));
  }
  return v;
}

interface Pool {
  counts: Uint8Array;
  jokers: number;
  size: number;
}

export function poolOf(tiles: Tile[]): Pool {
  const counts = new Uint8Array(alphabet().length);
  let jokers = 0;
  for (const t of tiles) {
    if (t.letter === null) jokers++;
    else counts[letterIndex(t.letter)]++;
  }
  return { counts, jokers, size: tiles.length };
}

/** Kelimeyi havuzdan kurmak için gereken joker sayısı; kurulamıyorsa -1. */
export function jokersNeeded(w: DictWord, counts: Uint8Array, jokers: number): number {
  let need = 0;
  for (let i = 0; i < counts.length; i++) {
    const d = w.counts[i] - counts[i];
    if (d > 0) {
      need += d;
      if (need > jokers) return -1;
    }
  }
  return need;
}

/** Istakadaki taşlarla kurulabilecek tüm sözlük kelimeleri. */
export function candidateWords(vocab: DictWord[], tiles: Tile[]): DictWord[] {
  const pool = poolOf(tiles);
  const out: DictWord[] = [];
  for (const w of vocab) {
    if (w.len > pool.size) continue;
    if (jokersNeeded(w, pool.counts, pool.jokers) >= 0) out.push(w);
  }
  return out;
}

/** Bir kelimeyi ıstakadaki somut taşlarla eşleştirir (gerekirse joker kullanır). */
export function specFor(word: string, tiles: Tile[]): WordSpec | null {
  const used = new Set<number>();
  const ids: number[] = [];
  const jokerLetters: Letter[] = [];
  const pending: number[] = [];
  const letters: Letter[] = [...word];
  // Aynı harf per'inde (JJJ) her taş ayrı renkte olmalı: renk tekrar ederse eksik taşı joker tamamlar
  const same = letters.length >= 3 && letters.every((l) => l === letters[0]);
  const colors = new Set<string>();
  letters.forEach((l, i) => {
    const t = tiles.find((x) => x.letter === l && !used.has(x.id) && !(same && colors.has(x.color)));
    if (t) {
      colors.add(t.color);
      used.add(t.id);
      ids[i] = t.id;
    } else pending.push(i);
  });
  for (const i of pending) {
    const j = tiles.find((x) => x.letter === null && !used.has(x.id));
    if (!j) return null;
    used.add(j.id);
    ids[i] = j.id;
  }
  // jokerLetters soldan sağa jokerlerin sırasına göre olmalı
  ids.forEach((id, i) => {
    if (tiles.find((t) => t.id === id)?.letter === null) jokerLetters.push(letters[i]);
  });
  return { tileIds: ids, jokerLetters };
}

// ---- Alfabe per'i önceliği -------------------------------------------------
/** Alfabe per'inde en çok kaç joker harcanır (joker değerli: dizinin tek eksiğini tamamlar). */
const RUN_MAX_JOKERS = 1;

/**
 * Istakadaki A'dan başlayan sıralı dizi (alfabe per'i adayı): her harften bir taş, eksik bir harfi joker
 * tamamlar. A gerçek taş olmalı. Dizideki harfler ve kullanılan taşlar döner (en çok 7 harf).
 */
export function alphaChain(rack: Tile[]): { letters: Letter[]; ids: number[] } {
  const abc = alphabet().filter((l) => l.length === 1) as Letter[];
  const letters: Letter[] = [];
  const ids: number[] = [];
  let jokers = Math.min(RUN_MAX_JOKERS, rack.filter((t) => t.letter === null).length);
  if (!rack.some((t) => t.letter === abc[0])) return { letters, ids };
  for (const l of abc.slice(0, ALPHA_RUN_MAX)) {
    const t = rack.find((x) => x.letter === l);
    if (t) ids.push(t.id);
    else if (jokers > 0) jokers--;
    else break;
    letters.push(l);
  }
  // Sondaki joker diziyi uzatmaz (ABC + joker yerine ABC yeter): yalnızca aradaki eksiği tamamlar
  while (letters.length && !rack.some((x) => x.letter === letters[letters.length - 1])) letters.pop();
  return { letters, ids };
}

/** Istakadan kurulabilecek en uzun alfabe per'i (ABC … ABCÇDEF); yoksa null. */
export function bestAlphaRun(rack: Tile[]): string | null {
  const { letters } = alphaChain(rack);
  return letters.length >= ALPHA_RUN_MIN ? letters.join("") : null;
}

/** Atılmaması gereken taşlar: A'dan başlayan dizinin (en az 2 harf: AB…) taşları. */
export function alphaKeepIds(rack: Tile[]): Set<number> {
  const { letters, ids } = alphaChain(rack);
  return new Set(letters.length >= 2 ? ids : []);
}

/** Bu taş ıstakadaki A'dan başlayan diziyi uzatır mı (yandan almaya değer mi)? */
export function extendsAlphaChain(rack: Tile[], t: Tile): boolean {
  if (!t.letter) return false;
  const before = alphaChain(rack).letters.length;
  return alphaChain([...rack, t]).letters.length > before && alphaChain([...rack, t]).letters.length >= 2;
}

/**
 * Açılış planı, alfabe per'i önce: ıstakada alfabe per'i varsa onunla açar (eşik varsa kalan taşlarla
 * tamamlanır); olmazsa normal plan.
 */
export function planOpeningRunFirst(
  vocab: DictWord[],
  rack: Tile[],
  maxWords = 4,
  style: "az" | "cok" = "cok",
  threshold = RULES.openThreshold,
): string[] | null {
  const run = bestAlphaRun(rack);
  if (run) {
    const spec = specFor(run, rack);
    if (spec) {
      const value = [...run].reduce((s, l) => s + letterValue(l), 0);
      if (value >= threshold) return [run];
      const rest = rack.filter((t) => !spec.tileIds.includes(t.id));
      const more = planOpening(vocab, rest, Math.max(1, maxWords - 1), style, threshold - value);
      if (more) return [run, ...more];
    }
  }
  return planOpening(vocab, rack, maxWords, style, threshold);
}

/** El açmak için açılış eşiğine ulaşan, birbirinden bağımsız kelimeler arar. */
export function planOpening(
  vocab: DictWord[],
  rack: Tile[],
  maxWords = 4,
  style: "az" | "cok" = "cok",
  threshold = RULES.openThreshold,
): string[] | null {
  const list = candidateWords(vocab, rack)
    .slice()
    .sort((a, b) => b.value - a.value)
    .slice(0, 300);
  const pool = poolOf(rack);
  let best: { words: string[]; used: number; value: number; longest: number } | null = null;
  let budget = 6000;
  const chosen: DictWord[] = [];

  const rec = (start: number, counts: Uint8Array, jokers: number, used: number, value: number) => {
    if (--budget < 0) return;
    if (chosen.length && value >= threshold) {
      // "az": insan gibi kısa kelimelerle açar (en uzun kelimesi en kısa olan plan), sonra en az taş
      const longest = Math.max(...chosen.map((c) => c.len));
      const better =
        !best ||
        (style === "cok"
          ? used > best.used
          : longest < best.longest || (longest === best.longest && used < best.used));
      if (better) best = { words: chosen.map((c) => c.word), used, value, longest };
      if (style === "az") return; // daha fazla kelime eklemeye gerek yok
    }
    if (chosen.length >= maxWords) return;
    for (let i = start; i < list.length; i++) {
      const w = list[i];
      if (used + w.len > pool.size) continue;
      const need = jokersNeeded(w, counts, jokers);
      if (need < 0) continue;
      const next = counts.slice();
      for (let k = 0; k < next.length; k++) next[k] = Math.max(0, next[k] - w.counts[k]);
      chosen.push(w);
      rec(i + 1, next, jokers - need, used + w.len, value + w.value);
      chosen.pop();
      if (budget < 0) return;
    }
  };
  rec(0, pool.counts, pool.jokers, 0, 0);
  return best ? (best as { words: string[] }).words : null;
}

/** Elin ne kadar "iyi" olduğuna dair kaba bir tahmin: açgözlü bağımsız kelime değerleri. */
function handStrength(rack: Tile[], cands: DictWord[]): number {
  const pool = poolOf(rack);
  const usable = cands
    .filter((w) => w.len <= pool.size && jokersNeeded(w, pool.counts, pool.jokers) >= 0)
    .sort((a, b) => b.value + b.len * 4 - (a.value + a.len * 4));
  let counts = pool.counts;
  let jokers = pool.jokers;
  let score = 0;
  for (const w of usable) {
    const need = jokersNeeded(w, counts, jokers);
    if (need < 0) continue;
    counts = counts.map((c, k) => Math.max(0, c - w.counts[k]));
    jokers -= need;
    score += w.value + w.len * 4;
  }
  return score;
}

function chooseDiscard(state: GameState, vocab: DictWord[]): Tile {
  const p = state.players[state.current];
  const cands = candidateWords(vocab, p.rack);
  const nonJokers = p.rack.filter((t) => t.letter !== null);
  // Yandan alınan taş aynı turda geri atılmaz (iki bilgisayarın aynı taşı
  // sonsuza dek birbirine atıp alması engellenir); başka seçenek yoksa atılır.
  const taken = takenThisTurn(state);
  const fresh = taken ? nonJokers.filter((t) => t.letter !== taken) : nonJokers;
  const options = fresh.length ? fresh : nonJokers.length ? nonJokers : p.rack;
  // Sesli harfler (A, E, İ …) atılmaz; ıstakada sesli harf yarıdan fazlaysa fazlası atılabilir.
  // Aynı harften birden çok olan taş biraz daha kolay gider.
  const vowels = nonJokers.filter((t) => isVowel(t.letter!)).length;
  const tooManyVowels = vowels * 2 > nonJokers.length;
  const same = (l: string) => nonJokers.filter((t) => t.letter === l).length;
  // A'dan başlayan dizinin (AB, ABC…) taşları tutulur: alfabe per'i önceliği
  const runKeep = alphaKeepIds(p.rack);
  let best = options[0];
  let bestScore = -Infinity;
  for (const t of options) {
    const rest = p.rack.filter((x) => x.id !== t.id);
    let s = handStrength(rest, cands);
    if (runKeep.has(t.id)) s -= 5_000;
    if (p.opened) s += tilePenalty(t) * 0.5;
    if (t.letter && isVowel(t.letter) && !tooManyVowels) s -= 10_000;
    if (t.letter && same(t.letter) > 1) s += 5;
    if (s > bestScore) {
      bestScore = s;
      best = t;
    }
  }
  return best;
}

/** Açmış oyuncu, yandan alınacak taşla bu tur kelime koyabilir ya da işleyebilir mi? */
function usableNow(dict: Dictionary, vocab: DictWord[], state: GameState, rack: Tile[], top: Tile): boolean {
  const l = top.letter;
  if (!l) return true;
  const words = candidateWords(vocab, [...rack, top]).filter((w) => w.len <= rack.length && w.word.includes(l));
  if (words.some((w) => specFor(w.word, [...rack, top]) !== null)) return true;
  if (rack.length < 1) return false;
  for (const tw of state.table) {
    const base = wordString(tw.tiles);
    if ((dict.has(base + l) && knows(vocab, base + l)) || (dict.has(l + base) && knows(vocab, l + base))) return true;
  }
  return false;
}

/** Bu turda soldan (yandan) alınan taşın harfi; alınmadıysa null. */
function takenThisTurn(state: GameState): string | null {
  for (let i = state.log.length - 1; i >= 0; i--) {
    const e = state.log[i] as { k: string; p?: { letter?: string } };
    if (e.k === "discarded") return null;
    if (e.k === "tookDiscard") return e.p?.letter ?? null;
  }
  return null;
}

/** Bu elde kaçıncı tur (0'dan): atılan taş sayısı / oyuncu sayısı. */
function roundOf(state: GameState): number {
  const thrown = state.discards.reduce((n, d) => n + d.length, 0);
  return Math.floor(thrown / state.players.length);
}

/** Bilgisayar oyuncusunun tek bir hamlesini yapar (çek, aç/koy/işle veya at). */
export function botStep(dict: Dictionary, state: GameState, level: BotLevel = "orta"): GameState {
  const vocab = vocabularyFor(dict, level, state.minWord ?? 0);
  const profile = BOT_PROFILES[level];
  const p = state.players[state.current];

  if (state.phase === "draw") {
    const top = takeableDiscard(state);
    if (top) {
      if (top.letter === null) return drawFromDiscard(state);
      const cands = candidateWords(vocab, [...p.rack, top]);
      const gain = handStrength([...p.rack, top], cands) - handStrength(p.rack, cands);
      // Açmış oyuncu yandan taşı ancak hemen kullanabilecekse alır (kelime koyma
      // ya da işleme); yoksa desteden çeker. Bu, el sonunda iki bilgisayarın
      // aynı taşları sonsuza dek birbirine atıp almasını önler.
      const usable = !p.opened || usableNow(dict, vocab, state, p.rack, top);
      if (gain >= 15 && usable) return drawFromDiscard(state);
      // Alfabe per'i önceliği: A'dan başlayan diziyi uzatan taş yandan alınır (açmamışken)
      if (!p.opened && extendsAlphaChain(p.rack, top)) return drawFromDiscard(state);
    }
    return drawFromDeck(state);
  }

  // Son taşlar da kelime olarak yere konabilir (bitirmek için taş atmak gerekmez); oyuncuyla eşit şartlar
  const keep = 0;
  const tryExtend = () => {
    const ext = findExtension(dict, state, p.rack, profile.extendMaxTiles, keep, profile.maxWordLen);
    if (!ext) return null;
    try {
      return extendWord(dict, state, ext.wordId, ext.side, { tileIds: ext.tileIds, jokerLetters: [] });
    } catch {
      return null;
    }
  };

  if (state.turnPlays >= profile.playsPerTurn) {
    // Kelime hakkı bitti; işleme hevesi: birkaç ek işleme daha yapabilir
    if (p.opened && state.turnPlays < profile.playsPerTurn + profile.extraExtends) {
      const next = tryExtend();
      if (next) return next;
    }
  } else if (!p.opened && roundOf(state) + 1 >= (profile.openFromRound ?? 1)) {
    const plan = planOpeningRunFirst(vocab, p.rack, profile.maxOpenWords, profile.openStyle, Math.max(openNeedOf(state), profile.openThreshold ?? 0));
    if (plan) {
      const specs: WordSpec[] = [];
      let remaining = p.rack;
      for (const w of plan) {
        const spec = specFor(w, remaining);
        if (!spec) break;
        specs.push(spec);
        remaining = remaining.filter((t) => !spec.tileIds.includes(t.id));
      }
      if (specs.length === plan.length) {
        try {
          return openHand(dict, state, specs);
        } catch {
          /* plan geçersizse atmaya geç */
        }
      }
    }
  } else if (p.opened) {
    // Önce yerdeki kelimelere işle (oyunu hareketlendirir), sonra yeni kelime koy (en bilinen önce)
    const next = tryExtend();
    if (next) return next;
    // Alfabe per'i önce: ıstakada ABC… varsa yere konur
    const run = bestAlphaRun(p.rack);
    const runSpec = run && specFor(run, p.rack);
    if (runSpec) {
      try {
        return layWord(dict, state, runSpec);
      } catch {
        /* olmazsa kelimelere geç */
      }
    }
    // Dağarcık sıklık sırasında: en bilinen kelime önce
    const cands = candidateWords(vocab, p.rack).filter((w) => w.len <= p.rack.length - keep);
    for (const w of cands.slice(0, 20)) {
      const spec = specFor(w.word, p.rack);
      if (!spec) continue;
      try {
        return layWord(dict, state, spec);
      } catch {
        /* sıradakini dene */
      }
    }
  }

  return discardTile(state, chooseDiscard(state, vocab).id);
}

/**
 * Yerdeki kelimelere eklenebilecek en iyi harf(ler)i bulur: tek harf ya da (maxTiles 2 ise)
 * iki harf, başa veya sona. Joker işlemede harcanmaz. Daha çok harf ve daha yüksek değer önce.
 * Sözlüğün tamamı kullanılır (bilgisayar, kelimenin çekimli hâllerini de tanır);
 * oluşan kelime en fazla maxLen harf olur.
 */
export function findExtension(dict: Dictionary, state: GameState, rack: Tile[], maxTiles: number, keep: number, maxLen = Infinity) {
  const letters = rack.filter((t) => t.letter !== null);
  let best: { wordId: number; side: "start" | "end"; tileIds: number[]; score: number } | null = null;
  const consider = (wordId: number, side: "start" | "end", tiles: Tile[], word: string) => {
    // Alfabe per'i 7 taşa kadar uzatılabilir (seviyenin kelime uzunluğu sınırına takılmaz)
    const run = dict.isAlphaRun(word);
    if (rack.length - tiles.length < keep || (word.length > maxLen && !run) || !dict.has(word)) return;
    const tw = state.table.find((x) => x.id === wordId)!;
    if (sameLetterProblem(word, [...tw.tiles.map((x) => x.tile), ...tiles])) return;
    // Alfabe per'ini uzatmak önce gelir
    const score = (run ? 10_000 : 0) + tiles.length * 100 + tiles.reduce((n, t) => n + letterValue(t.letter!), 0);
    if (!best || score > best.score) best = { wordId, side, tileIds: tiles.map((t) => t.id), score };
  };
  for (const tw of state.table) {
    const base = wordString(tw.tiles);
    for (let i = 0; i < letters.length; i++) {
      const a = letters[i];
      consider(tw.id, "end", [a], base + a.letter);
      consider(tw.id, "start", [a], a.letter + base);
      if (maxTiles < 2) continue;
      for (let j = 0; j < letters.length; j++) {
        if (j === i) continue;
        const b = letters[j];
        consider(tw.id, "end", [a, b], base + a.letter + b.letter);
        consider(tw.id, "start", [a, b], a.letter! + b.letter + base);
      }
    }
  }
  return best as { wordId: number; side: "start" | "end"; tileIds: number[]; score: number } | null;
}

const knownSets = new WeakMap<DictWord[], Set<string>>();
function knows(vocab: DictWord[], w: string): boolean {
  let set = knownSets.get(vocab);
  if (!set) knownSets.set(vocab, (set = new Set(vocab.map((v) => v.word))));
  return set.has(w);
}

/**
 * Otomatik per: ıstakadaki taşlarla kurulabilecek, birbiriyle çakışmayan ve
 * toplam değeri en yüksek kelime setini bulur (tüm sözlük). Eşit değerde daha
 * çok taş kullanan tercih edilir. Kelimeler ve joker harfleri döner.
 */
export function bestArrangement(
  dict: Dictionary,
  rack: Tile[],
  maxWords = 5,
  /** Kelime uzunluğu sınırı (ör. Çayhane TAŞ DİZ: 3–5 harf) */
  lens: { min?: number; max?: number } = {},
): { word: string; spec: WordSpec }[] {
  const list = candidateWords(dict.entries, rack)
    .filter((w) => w.len >= (lens.min ?? 0) && w.len <= (lens.max ?? Infinity))
    .sort((a, b) => b.value - a.value || b.len - a.len)
    .slice(0, 400);
  const pool = poolOf(rack);
  let best: { words: DictWord[]; value: number; used: number } = { words: [], value: 0, used: 0 };
  let budget = 30000;
  const chosen: DictWord[] = [];
  const rec = (start: number, counts: Uint8Array, jokers: number, used: number, value: number) => {
    if (--budget < 0) return;
    if (value > best.value || (value === best.value && used > best.used)) best = { words: chosen.slice(), value, used };
    if (chosen.length >= maxWords) return;
    for (let i = start; i < list.length; i++) {
      const w = list[i];
      if (used + w.len > pool.size) continue;
      const need = jokersNeeded(w, counts, jokers);
      if (need < 0) continue;
      const next = counts.slice();
      for (let k = 0; k < next.length; k++) next[k] = Math.max(0, next[k] - w.counts[k]);
      chosen.push(w);
      rec(i + 1, next, jokers - need, used + w.len, value + w.value);
      chosen.pop();
      if (budget < 0) return;
    }
  };
  rec(0, pool.counts, pool.jokers, 0, 0);
  // Kelimeleri somut taşlara eşle
  const out: { word: string; spec: WordSpec }[] = [];
  let remaining = rack;
  for (const w of best.words) {
    const spec = specFor(w.word, remaining);
    if (!spec) break;
    out.push({ word: w.word, spec });
    remaining = remaining.filter((t) => !spec.tileIds.includes(t.id));
  }
  return out;
}
