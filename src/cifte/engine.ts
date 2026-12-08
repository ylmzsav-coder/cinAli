/**
 * Çifte Telli: 4 kişilik eşleştirme oyunu (okey gibi çek-at).
 *
 * - 14 figür (6 hayvan ve Tarzan'ın erkeği ve dişisi), her figürden 8 taş = 112 taş + 2 Joker = 114 taş.
 * - Herkese 14 taş dağıtılır, ilk başlayana 15 (ilk sırasında taş çekmez, bir taş atar).
 * - Sırası gelen desteden bir taş çeker ya da soldaki oyuncunun (bir önceki) attığı son taşı alır,
 *   sonra bir taş atar. Attıktan sonra ıstakasındaki 14 taş 7 farklı çift (her hayvanın erkeği + dişisi,
 *   her türden yalnız bir çift) oluyorsa kazanır. Joker eksik eşin yerine geçer; iki Joker bir çift sayılır.
 * - Deste biterse kimse kazanamaz: berabere, giriş ücretleri iade edilir.
 */

export const SPECIES = ["aslan", "koyun", "sigir", "tavuk", "geyik", "goril", "tarzan"] as const;
export type Species = (typeof SPECIES)[number];
export type Sex = "e" | "d";
/** Figür kimliği: hayvan + cinsiyet (ör. "sigir-e" = boğa, "sigir-d" = inek). */
export type FigId = `${Species}-${Sex}`;
export const FIGURES: FigId[] = SPECIES.flatMap((s) => [`${s}-e`, `${s}-d`] as FigId[]);

export const PER_FIGURE = 8;
export const JOKERS = 2;
export const HAND = 14;
export const PLAYERS = 4;
export const PAIRS_TO_WIN = HAND / 2;

/** Taş: F = figür kimliği (Çifte Telli'de hayvan figürü, Uzay'da gök cismi). */
export interface CTile<F extends string = FigId> {
  id: number;
  /** null = Joker */
  fig: F | null;
}

export interface CPlayer<F extends string = FigId> {
  name: string;
  bot: boolean;
  rack: CTile<F>[];
}

/** Çek-at oyunlarının ortak durumu (Çifte Telli ve Uzay). */
export interface CState<F extends string = FigId> {
  /** Kayıt sürümü: eski kayıtlar (ör. fil içeren Çifte Telli) yüklenmez. */
  v: number;
  seed: number;
  players: CPlayer<F>[];
  deck: CTile<F>[];
  /** Her oyuncunun attığı taşlar (son atılan en sonda). */
  discards: CTile<F>[][];
  current: number;
  /** "draw": taş çekecek/alacak; "discard": taş atacak; "over": oyun bitti. */
  phase: "draw" | "discard" | "over";
  /** Kazanan oyuncu; null = berabere (deste bitti). */
  winner?: number | null;
  turns: number;
}

export const speciesOf = (f: FigId) => f.split("-")[0] as Species;
export const sexOf = (f: FigId) => f.split("-")[1] as Sex;
export const mateOf = (f: FigId): FigId => `${speciesOf(f)}-${sexOf(f) === "e" ? "d" : "e"}` as FigId;

/** Basit, tekrarlanabilir rastgele sayı üreteci. */
export function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSet(): CTile[] {
  const tiles: CTile[] = [];
  let id = 0;
  for (const f of FIGURES) for (let i = 0; i < PER_FIGURE; i++) tiles.push({ id: id++, fig: f });
  for (let i = 0; i < JOKERS; i++) tiles.push({ id: id++, fig: null });
  return tiles;
}

export function newCifte(names: string[], bots: boolean[], seed: number): CState {
  const r = rng(seed);
  const tiles = createSet();
  for (let i = tiles.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
  }
  const starter = Math.floor(r() * PLAYERS);
  const players = names.map((name, i) => ({ name, bot: bots[i], rack: tiles.splice(0, HAND + (i === starter ? 1 : 0)) }));
  return { v: 2, seed, players, deck: tiles, discards: players.map(() => []), current: starter, phase: "discard", turns: 0 };
}

/** Bir önceki (soldaki) oyuncu: sıra 0 → 1 → 2 → 3 yönünde döner. */
export const prevOf = (i: number) => (i + PLAYERS - 1) % PLAYERS;
export const nextOf = (i: number) => (i + 1) % PLAYERS;

/** Istakadaki çiftler: her türden en fazla bir çift sayılır (aynı türün ikinci çifti sayılmaz). */
export function pairInfo(rack: CTile[]) {
  const have = new Set<FigId>();
  let jokers = 0;
  for (const t of rack) {
    if (t.fig === null) jokers++;
    else have.add(t.fig);
  }
  let pairs = 0;
  let half = 0;
  for (const s of SPECIES) {
    const e = have.has(`${s}-e`);
    const d = have.has(`${s}-d`);
    if (e && d) pairs++;
    else if (e || d) half++;
  }
  return { pairs, half, jokers };
}

/** Tamamlanan farklı çift sayısı: Joker eksik eşin yerine geçer, artan iki Joker eksik bir türün çifti olur. */
export function pairCount(rack: CTile[]): number {
  const { pairs, half, jokers } = pairInfo(rack);
  const used = Math.min(half, jokers);
  return Math.min(SPECIES.length, pairs + used + Math.floor((jokers - used) / 2));
}

/** 14 taş 7 farklı çift mi (her hayvanın erkeği ve dişisi; Joker eksiğin yerine)? */
export function isComplete(rack: CTile[]): boolean {
  return rack.length === HAND && pairCount(rack) >= PAIRS_TO_WIN;
}

export class CifteError extends Error {}

const clone = <S,>(s: S): S => structuredClone(s);

export function endDraw<F extends string>(s: CState<F>): CState<F> {
  s.phase = "over";
  s.winner = null;
  return s;
}

/** Desteden taş çeker. */
export function drawTile<F extends string>(prev: CState<F>): CState<F> {
  if (prev.phase !== "draw") throw new CifteError("notNow");
  const s = clone(prev);
  if (!s.deck.length) return endDraw(s);
  s.players[s.current].rack.push(s.deck.pop()!);
  s.phase = "discard";
  return s;
}

/** Soldaki oyuncunun attığı son taşı alır. */
export function takeDiscard<F extends string>(prev: CState<F>): CState<F> {
  if (prev.phase !== "draw") throw new CifteError("notNow");
  const pile = prev.discards[prevOf(prev.current)];
  if (!pile.length) throw new CifteError("nothingToTake");
  const s = clone(prev);
  s.players[s.current].rack.push(s.discards[prevOf(s.current)].pop()!);
  s.phase = "discard";
  return s;
}

/** Taş atar; kalan taşlar oyunu bitiriyorsa (Çifte Telli'de 14 taş 7 farklı çift) oyuncu kazanır, değilse sıra sağdakine geçer. */
export function discardTile<F extends string>(prev: CState<F>, tileId: number, complete: (rack: CTile<F>[]) => boolean = isComplete as unknown as (rack: CTile<F>[]) => boolean): CState<F> {
  if (prev.phase !== "discard") throw new CifteError("drawFirst");
  const s = clone(prev);
  const p = s.players[s.current];
  const k = p.rack.findIndex((t) => t.id === tileId);
  if (k < 0) throw new CifteError("noTile");
  const [t] = p.rack.splice(k, 1);
  s.discards[s.current].push(t);
  if (complete(p.rack)) {
    s.phase = "over";
    s.winner = s.current;
    return s;
  }
  s.current = nextOf(s.current);
  s.turns++;
  s.phase = "draw";
  // Deste bitti ve kimse kazanamadı: berabere (atılan taşlar elden ele dolaşıp oyun uzamasın)
  if (!s.deck.length) return endDraw(s);
  return s;
}

// ---- Bilgisayar ----

/** Bu taş ıstakaya girince eşsiz taş sayısı azalıyor mu (çift tamamlıyor mu)? */
export function helps(rack: CTile[], t: CTile): boolean {
  if (t.fig === null) return true;
  return pairCount(rack.concat(t)) > pairCount(rack);
}

/** Atılacak taş: Joker atılmaz; eşsiz taşlardan, eşi en çok tükenmiş (masada en çok atılmış) olan. */
export function discardChoice(s: CState, i = s.current, r: () => number = Math.random): number {
  const rack = s.players[i].rack;
  const seen = new Map<FigId, number>();
  for (const pile of s.discards) for (const t of pile) if (t.fig) seen.set(t.fig, (seen.get(t.fig) ?? 0) + 1);
  let best: CTile | null = null;
  let bestScore = -Infinity;
  for (const t of rack) {
    if (t.fig === null) continue;
    const rest = rack.filter((x) => x.id !== t.id);
    // Atınca çift sayısı düşmüyorsa iyi aday; eşi masada çok görülmüşse daha da iyi
    const dup = rest.some((x) => x.fig === t.fig) ? 5 : 0;
    const mateHeld = rest.some((x) => x.fig === mateOf(t.fig!)) ? 0 : 2;
    const score = pairCount(rest) * 10 + dup + mateHeld + (seen.get(mateOf(t.fig)) ?? 0) * 0.5 + r() * 0.5;
    if (score > bestScore) { bestScore = score; best = t; }
  }
  return (best ?? rack[rack.length - 1]).id;
}

/** Bilgisayar en erken bu kadar hamleden sonra elini açabilir (4 tur × 4 oyuncu; 5. turda). */
export const BOT_MIN_TURNS = 16;

/**
 * Erken bitirmeyi önler: bilgisayar ilk 4 tur dolmadan elini açacak taşı atmaz, onun yerine
 * dizisini bozan başka bir taş atar (Joker / Astronot atılmaz). İnsan oyuncuya dokunmaz.
 */
export function safeDiscard<F extends string>(s: CState<F>, id: number, complete: (rack: CTile<F>[]) => boolean): number {
  const p = s.players[s.current];
  if (!p.bot || s.turns >= BOT_MIN_TURNS) return id;
  const without = (tid: number) => p.rack.filter((x) => x.id !== tid);
  if (!complete(without(id))) return id;
  const ok = (t: CTile<F>) => !complete(without(t.id));
  const isJoker = (t: CTile<F>) => t.fig === null || t.fig === "astronaut";
  return (p.rack.find((t) => !isJoker(t) && ok(t)) ?? p.rack.find(ok))?.id ?? id;
}

/**
 * Bilgisayarın taş atması: ilk 4 tur dolmadan eli açmamak için önce dizisini bozan bir taş atar;
 * hangi taşı atsa da el tamam kalıyorsa (ör. jokerlerle) elini açmadan bekler.
 */
export function botDiscard<F extends string>(s: CState<F>, id: number, complete: (rack: CTile<F>[]) => boolean): CState<F> {
  const early = s.players[s.current].bot && s.turns < BOT_MIN_TURNS;
  return discardTile(s, safeDiscard(s, id, complete), early ? () => false : complete);
}

/** Bilgisayar hamlesi: işine yarıyorsa soldakinin taşını alır, yoksa çeker; sonra bir taş atar. */
export function botStep(s: CState, r: () => number = Math.random): CState {
  if (s.phase === "over") return s;
  if (s.phase === "draw") {
    const pile = s.discards[prevOf(s.current)];
    const top = pile[pile.length - 1];
    // Bazen fırsatı kaçırır (oyun hep bilgisayara gitmesin)
    if (top && helps(s.players[s.current].rack, top) && r() < 0.85) return takeDiscard(s);
    if (s.deck.length) return drawTile(s);
    if (top) return takeDiscard(s);
    return endDraw(clone(s));
  }
  return botDiscard(s, discardChoice(s, s.current, r), isComplete);
}

/** Süre/çıkış durumunda insan oyuncu için otomatik hamle. */
export const autoStep = (s: CState) => botStep(s, () => 0.99);
