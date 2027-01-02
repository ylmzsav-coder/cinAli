/**
 * Uzay: 2 kişilik toplama oyunu (okey gibi çek-at; kullanıcının isteğiyle 4 → 2 kişi, Çiftetelli masa düzeni, Aralık 2026).
 *
 * - 14 figür: 8 gezegen (MERCURY, VENUS, WORLD, MARS, JUPITER, SATURN, URANUS, NEPTUNE),
 *   3 gök cismi (SUN, MOON, STAR) ve 3 uzay figürü (ASTRONAUT, ALIEN, SHUTTLE).
 * - Taşlar: 14 figürün her birinden COPIES taş ve 4 joker (yıldırım ⚡; iç adı "bulb"): 74 taş
 *   (kullanıcının isteğiyle figür başına 8 → 7 → 5, joker 2 → 4, Aralık 2026).
 *   Joker eksik olan herhangi bir figürün yerine geçer.
 * - Per sayısı 14'tür. Herkese 14 taş dağıtılır (okeydeki gibi). İlk başlayan da önce desteden
 *   taş çeker, sonra atar. Dağıtılan elde en çok DEAL_DISTINCT farklı taş olur (eller tekrar içerir).
 * - Sırası gelen desteden bir taş çeker ya da rakibin (soldaki oyuncunun) attığı son taşı alır, sonra bir taş atar.
 *   Attıktan sonra ıstakasındaki 14 taşın hepsi farklıysa (14 per) elini açar ve kazanır.
 * - Deste biterse atılan taşlar (her yığının en üstteki taşı kalır) karıştırılıp yeni deste olur;
 *   bu yalnızca bir kez olur. Deste yine biterse berabere, giriş ücretleri iade edilir.
 */
import { CState, CTile, discardTile, drawTile, endDraw, prevOf, botDiscard, rng, takeDiscard } from "../match/engine";

export const PLANETS = ["mercury", "venus", "world", "mars", "jupiter", "saturn", "uranus", "neptune"] as const;
export const SKY = ["sun", "moon", "star"] as const;
export const CREW = ["astronaut", "alien", "shuttle"] as const;
export const JOKER = "bulb" as const;
export const SYMBOLS = [...PLANETS, ...SKY, ...CREW, JOKER] as const;
export type Sym = (typeof SYMBOLS)[number];

/** Taş üzerindeki ad: İngilizce (Dünya: WORLD); Türkçede SYM_NAME_TR geçerlidir. */
export const SYM_NAME: Record<Sym, string> = {
  mercury: "MERCURY", venus: "VENUS", world: "WORLD", mars: "MARS", jupiter: "JUPITER", saturn: "SATURN",
  uranus: "URANUS", neptune: "NEPTUNE", sun: "SUN", moon: "MOON", star: "STAR", astronaut: "ASTRONAUT", alien: "ALIEN", shuttle: "SHUTTLE", bulb: "LIGHTNING",
};

/** Türkçe oyunda bütün taşlar Türkçe adlarıyla yazılır (önce gezegenler İngilizceydi: yarısı Türkçe yarısı İngilizce kalıyordu, 02.01.2027). */
export const SYM_NAME_TR: Partial<Record<Sym, string>> = { mercury: "MERKÜR", venus: "VENÜS", world: "DÜNYA", mars: "MARS", jupiter: "JÜPİTER", saturn: "SATÜRN", uranus: "URANÜS", neptune: "NEPTÜN", sun: "GÜNEŞ", moon: "AY", star: "YILDIZ", astronaut: "ASTRONOT", alien: "UZAYLI", shuttle: "MEKİK", bulb: "YILDIRIM" };

/** Taşın adı, dile göre. */
export const symName = (s: Sym, lang: string) => (lang === "tr" && SYM_NAME_TR[s]) || SYM_NAME[s];

/** Her figürden kaç taş. */
export let COPIES = 5;
/** Joker (yıldırım) sayısı. */
export const JOKERS = 4;
export const COUNT: Record<Sym, number> = Object.fromEntries(SYMBOLS.map((s) => [s, s === JOKER ? JOKERS : COPIES])) as Record<Sym, number>;
/** Yalnızca ayar ölçümü için. */
export function _tune(copies: number, deal: number) { COPIES = copies; DEAL_DISTINCT = deal; for (const k of SYMBOLS) if (k !== JOKER) COUNT[k] = copies; }

/** Toplanan figürler: 14'ü (joker hariç). */
export const SETS = [...PLANETS, ...SKY, ...CREW] as const;
export const HAND = 14;
export const TARGET = SETS.length; // 14 per
export const VERSION = 8;

export type UTile = CTile<Sym>;
export type UState = CState<Sym>;

export function createSet(): UTile[] {
  const tiles: UTile[] = [];
  let id = 0;
  for (const s of SYMBOLS) for (let i = 0; i < COUNT[s]; i++) tiles.push({ id: id++, fig: s });
  return tiles;
}

export function newUzay(names: string[], bots: boolean[], seed: number): UState {
  const r = rng(seed);
  const tiles = createSet();
  for (let i = tiles.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
  }
  const starter = Math.floor(r() * names.length);
  const hands = dealHands(tiles, names.length, HAND);
  const players = names.map((name, i) => ({ name, bot: bots[i], rack: hands[i] }));
  return { v: VERSION, seed, players, deck: tiles, discards: players.map(() => []), current: starter, phase: "draw", turns: 0 };
}


/**
 * El dağıtma: karışık desteden sırayla taş verilir, ama elde en çok DEAL_DISTINCT farklı taş olur
 * fazlası atlanır ve destede kalır. Böylece eller tekrar içerir,
 * 14 peri tamamlamak için daha çok taş çekmek gerekir ve oyun uzar. Kural herkes için aynıdır.
 */
export let DEAL_DISTINCT = 8;
// Taşlar okeydeki gibi sırayla birer birer dağıtılır (önce bir ele hepsi verilseydi, onun atladığı
// taşlar sonraki ellere geçer ve ilk el, yani oyuncunun eli, biraz zayıf kalırdı).
function dealHands(deck: UTile[], seats: number, n: number): UTile[][] {
  const hands: UTile[][] = Array.from({ length: seats }, () => []);
  const kinds = hands.map(() => new Set<string>());
  for (let round = 0; round < n; round++) for (let p = 0; p < seats; p++) {
    const key = (t: UTile) => (t.fig === JOKER ? `j${t.id}` : t.fig!);
    const i = deck.findIndex((t) => kinds[p].has(key(t)) || kinds[p].size < DEAL_DISTINCT);
    if (i < 0) continue;
    const [t] = deck.splice(i, 1);
    kinds[p].add(key(t));
    hands[p].push(t);
  }
  return hands;
}

/** Bilgisayar işine yarayan atılmış taşı bu olasılıkla alır (gerisinde desteden çeker). */
export const BOT_TAKE = 0.5;

/** Dizilen per sayısı: farklı figürler + joker (yıldırım) sayısı, en çok 14. */
export const distinctCount = (rack: UTile[]) =>
  Math.min(TARGET, new Set(rack.filter((x) => x.fig !== JOKER).map((x) => x.fig)).size + rack.filter((x) => x.fig === JOKER).length);

/** 14 taş 14 peri tamamlıyor mu (her taş farklı figür; eksikler joker)? */
export const isComplete = (rack: UTile[]) => rack.length === HAND && distinctCount(rack) === TARGET;

export const discardUzay = (s: UState, id: number) => discardTile(s, id, isComplete);

// ---- Bilgisayar ----

/** Bu taş işe yarar mı: joker ya da ıstakada olmayan bir figür. */
export const helps = (rack: UTile[], t: UTile) => t.fig === JOKER || !rack.some((x) => x.fig === t.fig);

/**
 * Atılacak taş: elde iki tane olan figürlerden biri (joker atılmaz);
 * masada çok görülen (tükenmekte olan değil, bol olan) sembol önce gider.
 */
export function discardChoice(s: UState, i = s.current, r: () => number = Math.random): number {
  const rack = s.players[i].rack;
  const seen = new Map<string, number>();
  for (const pile of s.discards) for (const t of pile) seen.set(t.fig!, (seen.get(t.fig!) ?? 0) + 1);
  let best: UTile | null = null;
  let bestScore = -Infinity;
  for (const t of rack) {
    if (t.fig === JOKER) continue;
    const dup = rack.filter((x) => x.fig === t.fig).length > 1;
    const score = (dup ? 100 : 0) + COUNT[t.fig!] + (seen.get(t.fig!) ?? 0) * 0.3 + r();
    if (score > bestScore) { bestScore = score; best = t; }
  }
  return (best ?? rack[rack.length - 1]).id;
}

/** Bilgisayar hamlesi: işine yarıyorsa soldakinin taşını alır, yoksa çeker; sonra bir taş atar. */
export function botStep(s: UState, r: () => number = Math.random): UState {
  if (s.phase === "over") return s;
  if (s.phase === "draw") {
    const pile = s.discards[prevOf(s.current, s.players.length)];
    const top = pile[pile.length - 1];
    // Bazen fırsatı kaçırır (oyun hep bilgisayara gitmesin)
    if (top && helps(s.players[s.current].rack, top) && r() < BOT_TAKE) return takeDiscard(s);
    if (s.deck.length) return drawTile(s);
    if (top) return takeDiscard(s);
    return endDraw(structuredClone(s));
  }
  return botDiscard(s, discardChoice(s, s.current, r), isComplete);
}

/** Süre/çıkış durumunda insan oyuncu için otomatik hamle. */
export const autoStep = (s: UState) => botStep(s, () => 0.99);
