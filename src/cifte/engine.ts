/**
 * Çiftetelli: 4 kişilik çift toplama oyunu (okey gibi çek-at), Uzay taşlarıyla.
 *
 * - 11 figür: 8 gezegen (MERCURY, VENUS, WORLD, MARS, JUPITER, SATURN, URANUS, NEPTUNE)
 *   ve 3 gök cismi (GÜNEŞ, AY, YILDIZ). Her figürden COPIES (9) taş ve 2 joker (YILDIRIM): 101 taş.
 *   Joker eksik olan herhangi bir taşın yerine geçer.
 * - Herkese 11 taş dağıtılır; ilk başlayan da (Uzay'daki gibi) önce desteden taş çeker.
 *   Dağıtılan elde bir figürden en çok iki taş olur.
 * - Sırası gelen desteden bir taş çeker ya da soldaki oyuncunun attığı son taşı alır.
 *   Taş işine yarıyorsa (çifti eksik bir figür ya da joker) ıstakaya girer, taş atmadan sıra geçer;
 *   işine yaramıyorsa (o figürün çifti zaten tamam) bir taş atar. Istaka böylece 11 taştan 22 taşa büyür.
 * - 22 taşı 11 çift olan (her figürden iki; eksikleri joker tamamlar) elini açar ve kazanır.
 * - Deste biterse atılan taşlar (her yığının en üstteki taşı yerinde kalır) karıştırılıp yeni deste olur;
 *   oyun biri kazanana kadar sürer. Karıştırılacak taş kalmazsa berabere, giriş ücretleri iade edilir.
 */
import { CState, CTile, PLAYERS, discardTile, drawTile, endDraw, nextOf, prevOf, botDiscard, rng, takeDiscard } from "../match/engine";
import { PLANETS, SKY, JOKER, type Sym } from "../uzay/engine";

export const FIGS = [...PLANETS, ...SKY] as const;
export const CSYMBOLS = [...FIGS, JOKER] as const;
export type CSym = (typeof CSYMBOLS)[number] & Sym;

/** Her figürden kaç taş. */
export let COPIES = 9;
/** Joker (yıldırım) sayısı. */
export const JOKERS = 2;
export const COUNT = (s: CSym) => (s === JOKER ? JOKERS : COPIES);
/** Yalnızca ayar ölçümü için. */
export function _tune(copies: number) { COPIES = copies; }

/** Dağıtılan taş ve oyunu bitiren ıstaka. */
export const DEAL = 11;
export const HAND = 22;
/** Çift sayısı (hedef). */
export const TARGET = FIGS.length; // 11
export const VERSION = 4;

export type CfTile = CTile<CSym>;
export type CfState = CState<CSym>;

export function createSet(): CfTile[] {
  const tiles: CfTile[] = [];
  let id = 0;
  for (const s of CSYMBOLS) for (let i = 0; i < COUNT(s); i++) tiles.push({ id: id++, fig: s });
  return tiles;
}

export function newCifte(names: string[], bots: boolean[], seed: number): CfState {
  const r = rng(seed);
  const tiles = createSet();
  for (let i = tiles.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
  }
  const starter = Math.floor(r() * PLAYERS);
  const players = names.map((name, i) => ({ name, bot: bots[i], rack: dealHand(tiles, DEAL) }));
  return { v: VERSION, seed, players, deck: tiles, discards: players.map(() => []), current: starter, phase: "draw", turns: 0 };
}

/** El dağıtma: bir figürden en çok iki taş verilir; fazlası destede kalır. */
function dealHand(deck: CfTile[], n: number): CfTile[] {
  const hand: CfTile[] = [];
  const m = new Map<string, number>();
  for (let i = 0; i < deck.length && hand.length < n; ) {
    const t = deck[i];
    const k = m.get(t.fig!) ?? 0;
    if (t.fig === JOKER || k < 2) { m.set(t.fig!, k + 1); hand.push(t); deck.splice(i, 1); }
    else i++;
  }
  return hand;
}

const counts = (rack: CfTile[]) => {
  const m = new Map<string, number>();
  for (const x of rack) if (x.fig !== JOKER) m.set(x.fig!, (m.get(x.fig!) ?? 0) + 1);
  return m;
};

/** Tamamlanan çift sayısı: tam çiftler + jokerle tamamlanan tekler (+ iki jokerden bir çift), en çok 11. */
export function pairCount(rack: CfTile[]): number {
  const m = counts(rack);
  let full = 0, single = 0;
  for (const f of FIGS) { const c = m.get(f) ?? 0; if (c >= 2) full++; else if (c === 1) single++; }
  const j = rack.length - [...m.values()].reduce((a, b) => a + b, 0);
  const used = Math.min(j, single);
  return Math.min(TARGET, full + used + Math.floor((j - used) / 2));
}

/** Istaka geçerli mi: hiçbir figürden ikiden fazla yok ve en çok 22 taş (fazla taş yoksa atmaya gerek yok). */
export const fits = (rack: CfTile[]) => rack.length <= HAND && [...counts(rack).values()].every((n) => n <= 2);

/**
 * Taş alındıktan sonra: işe yarıyorsa (ıstaka geçerli) taş tutulur; 11 çift tamamsa oyuncu kazanır,
 * değilse taş atmadan sıra geçer. İşe yaramıyorsa oyuncu bir taş atar.
 */
function afterGain(s: CfState): CfState {
  if (!fits(s.players[s.current].rack)) return s;
  if (isComplete(s.players[s.current].rack)) { s.phase = "over"; s.winner = s.current; return s; }
  s.current = nextOf(s.current);
  s.turns++;
  s.phase = "draw";
  if (!s.deck.length) return endDraw(s);
  return s;
}
/**
 * Deste bittiyse atılan taşlar yeniden deste olur: her oyuncunun yığınında en üstteki taş kalır
 * (soldakinin son taşı alınabilsin), altındakiler karıştırılır. Karıştırılacak taş yoksa değişmez.
 */
export function refillDeck(s: CfState): CfState {
  if (s.deck.length) return s;
  const pool: CfTile[] = [];
  for (const pile of s.discards) pool.push(...pile.splice(0, Math.max(0, pile.length - 1)));
  const r = rng(s.seed * 7919 + s.turns + 1);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  s.deck = pool;
  s.reshuffles = (s.reshuffles ?? 0) + 1;
  return s;
}
export const drawCifte = (s: CfState) => {
  const n = drawTile(s);
  if (n.phase !== "discard") return n;
  refillDeck(n);
  return afterGain(n);
};
export const takeCifte = (s: CfState) => afterGain(takeDiscard(s));

/** 22 taş 11 çift mi (her figürden iki; eksikleri joker tamamlar)? */
export const isComplete = (rack: CfTile[]) => rack.length === HAND && pairCount(rack) === TARGET;

export const discardCifte = (s: CfState, id: number) => discardTile(s, id, isComplete);

// ---- Bilgisayar ----

/** Bu taş işe yarar mı: joker ya da ıstakada ikiden az olan bir figür. */
export const helps = (rack: CfTile[], t: CfTile) => fits([...rack, t]);

/**
 * Atılacak taş: önce ikiden fazla olan figürlerin fazlası; yoksa tek kalan bir taş
 * (masada çok görülen, yani tamamlanması zor olan önce). Joker atılmaz.
 */
export function discardChoice(s: CfState, i = s.current, r: () => number = Math.random): number {
  const rack = s.players[i].rack;
  const m = counts(rack);
  const seen = new Map<string, number>();
  for (const pile of s.discards) for (const t of pile) seen.set(t.fig!, (seen.get(t.fig!) ?? 0) + 1);
  let best: CfTile | null = null;
  let bestScore = -Infinity;
  for (const t of rack) {
    if (t.fig === JOKER) continue;
    const c = m.get(t.fig!) ?? 0;
    const score = (c > 2 ? 100 + c : c === 1 ? 10 : 0) + (seen.get(t.fig!) ?? 0) * 0.5 + r();
    if (score > bestScore) { bestScore = score; best = t; }
  }
  return (best ?? rack[rack.length - 1]).id;
}

/** Bilgisayar işine yarayan atılmış taşı bu olasılıkla alır. */
export let BOT_TAKE = 0.5;
export function _tuneTake(p: number) { BOT_TAKE = p; }

/** Bilgisayar hamlesi: işine yarıyorsa soldakinin taşını alır, yoksa çeker; sonra bir taş atar. */
export function botStep(s: CfState, r: () => number = Math.random): CfState {
  if (s.phase === "over") return s;
  if (s.phase === "draw") {
    const pile = s.discards[prevOf(s.current)];
    const top = pile[pile.length - 1];
    if (top && helps(s.players[s.current].rack, top) && r() < BOT_TAKE) return takeCifte(s);
    if (s.deck.length) return drawCifte(s);
    if (top) return takeCifte(s);
    return endDraw(structuredClone(s));
  }
  return botDiscard(s, discardChoice(s, s.current, r), isComplete);
}

/** Süre/çıkış durumunda insan oyuncu için otomatik hamle. */
export const autoStep = (s: CfState) => botStep(s, () => 0.99);
