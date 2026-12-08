/**
 * Uzay: 4 kişilik toplama oyunu (Çifte Telli gibi çek-at).
 *
 * - 12 sembol: 8 gezegen (MERCURY, VENUS, WORLD, MARS, JUPITER, SATURN, URANUS, NEPTUNE),
 *   3 gök cismi (SUN, MOON, STAR) ve ASTRONAUT.
 * - Taşlar: her gezegenden 10 (80 taş), Güneş, Ay ve Yıldız'dan 8'er (24 taş), 2 Astronot: 106 taş.
 * - Astronot jokerdir: eksik olan herhangi bir taşın yerine geçer. Per sayısı 11'dir
 *   (8 gezegen + Güneş, Ay, Yıldız).
 * - Herkese 11 taş dağıtılır, ilk başlayana 12 (ilk sırasında taş çekmez, bir taş atar).
 * - Sırası gelen desteden bir taş çeker ya da soldaki oyuncunun attığı son taşı alır, sonra bir taş atar.
 *   Attıktan sonra ıstakasındaki 11 taş 11 peri tamamlıyorsa (her taş farklı, eksikler Astronot) elini açar ve kazanır.
 * - Deste biterse kimse kazanamaz: berabere, giriş ücretleri iade edilir.
 */
import { CState, CTile, PLAYERS, discardTile, drawTile, endDraw, prevOf, rng, takeDiscard } from "../cifte/engine";

export const PLANETS = ["mercury", "venus", "world", "mars", "jupiter", "saturn", "uranus", "neptune"] as const;
export const SKY = ["sun", "moon", "star"] as const;
export const SYMBOLS = [...PLANETS, ...SKY, "astronaut"] as const;
export type Sym = (typeof SYMBOLS)[number];

/** Taş üzerindeki ad: İngilizce (Dünya: WORLD); Türkçede SYM_NAME_TR geçerlidir. */
export const SYM_NAME: Record<Sym, string> = {
  mercury: "MERCURY", venus: "VENUS", world: "WORLD", mars: "MARS", jupiter: "JUPITER", saturn: "SATURN",
  uranus: "URANUS", neptune: "NEPTUNE", sun: "SUN", moon: "MOON", star: "STAR", astronaut: "ASTRONAUT",
};

/** Türkçe oyunda Güneş, Ay, Yıldız ve Astronot Türkçe adlarıyla yazılır; gezegenler İngilizce kalır. */
export const SYM_NAME_TR: Partial<Record<Sym, string>> = { sun: "GÜNEŞ", moon: "AY", star: "YILDIZ", astronaut: "ASTRONOT" };

/** Taşın adı, dile göre (yalnızca Türkçede dört taş Türkçe). */
export const symName = (s: Sym, lang: string) => (lang === "tr" && SYM_NAME_TR[s]) || SYM_NAME[s];

/** Her sembolden kaç taş: gezegen 10, Güneş/Ay/Yıldız 8, Astronot 2 (toplam 106). */
export const COUNT: Record<Sym, number> = Object.fromEntries(
  SYMBOLS.map((s) => [s, (PLANETS as readonly string[]).includes(s) ? 10 : s === "astronaut" ? 2 : 8]),
) as Record<Sym, number>;

/** Toplanan semboller: 8 gezegen + Güneş, Ay, Yıldız (Astronot joker). */
export const SETS = [...PLANETS, ...SKY] as const;
export const HAND = 11;
export const TARGET = SETS.length; // 11 per
export const VERSION = 2;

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
  const starter = Math.floor(r() * PLAYERS);
  const players = names.map((name, i) => ({ name, bot: bots[i], rack: tiles.splice(0, HAND + (i === starter ? 1 : 0)) }));
  return { v: VERSION, seed, players, deck: tiles, discards: players.map(() => []), current: starter, phase: "discard", turns: 0 };
}

const JOKER = "astronaut";

/** Dizilen per sayısı: farklı semboller + Astronot (joker) sayısı, en çok 11. */
export const distinctCount = (rack: UTile[]) =>
  Math.min(TARGET, new Set(rack.filter((x) => x.fig !== JOKER).map((x) => x.fig)).size + rack.filter((x) => x.fig === JOKER).length);

/** 11 taş 11 peri tamamlıyor mu (her taş farklı sembol ya da Astronot)? */
export const isComplete = (rack: UTile[]) => rack.length === HAND && distinctCount(rack) === TARGET;

export const discardUzay = (s: UState, id: number) => discardTile(s, id, isComplete);

// ---- Bilgisayar ----

/** Bu taş işe yarar mı: Astronot (joker) ya da ıstakada olmayan bir sembol. */
export const helps = (rack: UTile[], t: UTile) => t.fig === JOKER || !rack.some((x) => x.fig === t.fig);

/**
 * Atılacak taş: elde iki tane olan sembollerden biri (Astronot joker olduğu için atılmaz);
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
    const pile = s.discards[prevOf(s.current)];
    const top = pile[pile.length - 1];
    // Bazen fırsatı kaçırır (oyun hep bilgisayara gitmesin)
    if (top && helps(s.players[s.current].rack, top) && r() < 0.85) return takeDiscard(s);
    if (s.deck.length) return drawTile(s);
    if (top) return takeDiscard(s);
    return endDraw(structuredClone(s));
  }
  return discardUzay(s, discardChoice(s, s.current, r));
}

/** Süre/çıkış durumunda insan oyuncu için otomatik hamle. */
export const autoStep = (s: UState) => botStep(s, () => 0.99);
