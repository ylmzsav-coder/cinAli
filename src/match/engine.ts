/**
 * Çek-at oyunlarının ortak motoru (Uzay): taş, oyuncu ve oyun durumu; desteden çekme,
 * soldakinin taşını alma, taş atma ve bilgisayarın erken bitirmemesi.
 * Oyunu bitiren dizilimi her oyun kendisi verir (discardTile'ın "complete" fonksiyonu).
 */

export const PLAYERS = 4;

/** Taş: F = figür kimliği (Uzay'da gök cismi); null = Joker. */
export interface CTile<F extends string = string> {
  id: number;
  /** null = Joker */
  fig: F | null;
}

export interface CPlayer<F extends string = string> {
  name: string;
  bot: boolean;
  rack: CTile<F>[];
}

/** Çek-at oyununun durumu. */
export interface CState<F extends string = string> {
  /** Kayıt sürümü: kurallar değişince eski kayıtlar yüklenmez. */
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
  /** Deste bitip atılan taşlar kaç kez yeniden deste oldu. */
  reshuffles?: number;
}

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

/** Bir önceki (soldaki) oyuncu: sıra 0 → 1 → 2 → 3 yönünde döner. */
/** n: masadaki oyuncu sayısı (4 kişilik masa ya da 2 kişilik özel oda). */
export const prevOf = (i: number, n: number = PLAYERS) => (i + n - 1) % n;
export const nextOf = (i: number, n: number = PLAYERS) => (i + 1) % n;

export class MatchError extends Error {}

const clone = <S,>(s: S): S => structuredClone(s);

export function endDraw<F extends string>(s: CState<F>): CState<F> {
  s.phase = "over";
  s.winner = null;
  return s;
}

/**
 * Deste bittiyse atılan taşlar yeniden deste olur: her oyuncunun yığınında en üstteki taş kalır
 * (soldakinin son taşı alınabilsin), altındakiler karıştırılır. Karıştırılacak taş yoksa ya da deste
 * zaten karıştırıldıysa (MAX_RESHUFFLES) değişmez.
 */
/** Deste bir oyunda yalnızca bir kez karıştırılır; yine biterse oyun kazanansız biter, girişler iade edilir. */
export const MAX_RESHUFFLES = 1;
export function refillDeck<F extends string>(s: CState<F>): CState<F> {
  if (s.deck.length || (s.reshuffles ?? 0) >= MAX_RESHUFFLES) return s;
  const pool: CTile<F>[] = [];
  for (const pile of s.discards) pool.push(...pile.splice(0, Math.max(0, pile.length - 1)));
  if (!pool.length) return s;
  const r = rng(s.seed * 7919 + s.turns + 1);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  s.deck = pool;
  s.reshuffles = (s.reshuffles ?? 0) + 1;
  return s;
}

/** Desteden taş çeker; deste biterse atılan taşlar karıştırılıp yeni deste olur. */
export function drawTile<F extends string>(prev: CState<F>): CState<F> {
  if (prev.phase !== "draw") throw new MatchError("notNow");
  const s = clone(prev);
  if (!s.deck.length) return endDraw(s);
  s.players[s.current].rack.push(s.deck.pop()!);
  s.phase = "discard";
  refillDeck(s);
  return s;
}

/** Soldaki oyuncunun attığı son taşı alır. */
export function takeDiscard<F extends string>(prev: CState<F>): CState<F> {
  if (prev.phase !== "draw") throw new MatchError("notNow");
  const pile = prev.discards[prevOf(prev.current, prev.players.length)];
  if (!pile.length) throw new MatchError("nothingToTake");
  const s = clone(prev);
  s.players[s.current].rack.push(s.discards[prevOf(s.current, s.players.length)].pop()!);
  s.phase = "discard";
  return s;
}

/** Taş atar; kalan taşlar oyunu bitiriyorsa oyuncu kazanır, değilse sıra sağdakine geçer. */
export function discardTile<F extends string>(prev: CState<F>, tileId: number, complete: (rack: CTile<F>[]) => boolean): CState<F> {
  if (prev.phase !== "discard") throw new MatchError("drawFirst");
  const s = clone(prev);
  const p = s.players[s.current];
  const k = p.rack.findIndex((t) => t.id === tileId);
  if (k < 0) throw new MatchError("noTile");
  const [t] = p.rack.splice(k, 1);
  s.discards[s.current].push(t);
  if (complete(p.rack)) {
    s.phase = "over";
    s.winner = s.current;
    return s;
  }
  s.current = nextOf(s.current, s.players.length);
  s.turns++;
  s.phase = "draw";
  // Deste bitti ve kimse kazanamadı: berabere (atılan taşlar elden ele dolaşıp oyun uzamasın)
  if (!s.deck.length) return endDraw(s);
  return s;
}

// ---- Bilgisayar ----

// ---- Bilgisayar ----

/** Bilgisayar en erken bu kadar hamleden sonra elini açabilir (4 tur × 4 oyuncu; 5. turda). */
export const BOT_MIN_TURNS = 16;

/**
 * Erken bitirmeyi önler: bilgisayar ilk 4 tur dolmadan elini açacak taşı atmaz, onun yerine
 * dizisini bozan başka bir taş atar (Joker / yıldırım atılmaz). İnsan oyuncuya dokunmaz.
 */
export function safeDiscard<F extends string>(s: CState<F>, id: number, complete: (rack: CTile<F>[]) => boolean): number {
  const p = s.players[s.current];
  if (!p.bot || s.turns >= BOT_MIN_TURNS) return id;
  const without = (tid: number) => p.rack.filter((x) => x.id !== tid);
  if (!complete(without(id))) return id;
  const ok = (t: CTile<F>) => !complete(without(t.id));
  const isJoker = (t: CTile<F>) => t.fig === null || t.fig === "bulb" || t.fig === "jstar";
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
