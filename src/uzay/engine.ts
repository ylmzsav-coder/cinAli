/**
 * Uzay: 4 kişilik toplama oyunu (Çifte Telli gibi çek-at).
 *
 * - 12 sembol: 8 gezegen (MERCURY, VENUS, WORLD, MARS, JUPITER, SATURN, URANUS, NEPTUNE),
 *   3 gök cismi (SUN, MOON, STAR) ve ASTRONAUT.
 * - Taşlar: her gezegenden 10 (80 taş), Güneş, Ay ve Yıldız'dan 8'er (24 taş), 2 Astronot: 106 taş.
 * - Herkese 12 taş dağıtılır, ilk başlayana 13 (ilk sırasında taş çekmez, bir taş atar).
 * - Sırası gelen desteden bir taş çeker ya da soldaki oyuncunun attığı son taşı alır, sonra bir taş atar.
 *   Attıktan sonra ıstakasındaki 12 taşın tamamı farklıysa (12 sembolün hepsi) elini açar ve kazanır.
 * - Deste biterse kimse kazanamaz: berabere, giriş ücretleri iade edilir.
 */
import { CState, CTile, PLAYERS, discardTile, drawTile, endDraw, prevOf, rng, takeDiscard } from "../cifte/engine";

export const PLANETS = ["mercury", "venus", "world", "mars", "jupiter", "saturn", "uranus", "neptune"] as const;
export const SKY = ["sun", "moon", "star"] as const;
export const SYMBOLS = [...PLANETS, ...SKY, "astronaut"] as const;
export type Sym = (typeof SYMBOLS)[number];

/** Taş üzerindeki ad: 7 dilde de İngilizce (Dünya: WORLD). */
export const SYM_NAME: Record<Sym, string> = {
  mercury: "MERCURY", venus: "VENUS", world: "WORLD", mars: "MARS", jupiter: "JUPITER", saturn: "SATURN",
  uranus: "URANUS", neptune: "NEPTUNE", sun: "SUN", moon: "MOON", star: "STAR", astronaut: "ASTRONAUT",
};

/** Her sembolden kaç taş: gezegen 10, Güneş/Ay/Yıldız 8, Astronot 2 (toplam 106). */
export const COUNT: Record<Sym, number> = Object.fromEntries(
  SYMBOLS.map((s) => [s, (PLANETS as readonly string[]).includes(s) ? 10 : s === "astronaut" ? 2 : 8]),
) as Record<Sym, number>;

export const HAND = 12;
export const TARGET = SYMBOLS.length; // 12 farklı sembol
export const VERSION = 1;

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

/** Istakadaki farklı sembol sayısı (dizilen). */
export const distinctCount = (rack: UTile[]) => new Set(rack.map((x) => x.fig)).size;

/** 12 taşın tamamı farklı mı (12 sembolün hepsi)? */
export const isComplete = (rack: UTile[]) => rack.length === HAND && distinctCount(rack) === TARGET;

export const discardUzay = (s: UState, id: number) => discardTile(s, id, isComplete);

// ---- Bilgisayar ----

/** Bu taş ıstakada olmayan bir sembol mü? */
export const helps = (rack: UTile[], t: UTile) => !rack.some((x) => x.fig === t.fig);

/**
 * Atılacak taş: elde iki tane olan sembollerden biri (Astronot ancak ikincisiyse atılır);
 * masada çok görülen (tükenmekte olan değil, bol olan) sembol önce gider.
 */
export function discardChoice(s: UState, i = s.current, r: () => number = Math.random): number {
  const rack = s.players[i].rack;
  const seen = new Map<string, number>();
  for (const pile of s.discards) for (const t of pile) seen.set(t.fig!, (seen.get(t.fig!) ?? 0) + 1);
  let best: UTile | null = null;
  let bestScore = -Infinity;
  for (const t of rack) {
    const dup = rack.filter((x) => x.fig === t.fig).length > 1;
    if (!dup && t.fig === "astronaut") continue;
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
