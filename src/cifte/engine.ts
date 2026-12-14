/**
 * Çiftetelli: 2 kişilik çift toplama oyunu (okey gibi çek-at), Uzay taşlarıyla.
 *
 * - 10 figür: 8 gezegen (MERCURY, VENUS, WORLD, MARS, JUPITER, SATURN, URANUS, NEPTUNE) ve GÜNEŞ, AY.
 *   Her figürden COPIES (5) taş: 50; 14 BOŞ taş: 64; 2 joker (YILDIZ: kırmızı zemin, sarı yıldız, köşelerde J): 66 taş.
 *   Joker eksik olan herhangi bir taşın yerine geçer. BOŞ taş (beyaz, üstünde yalnızca "BOŞ" yazar) işe yaramaz
 *   (karavana): hiçbir çifte girmez; elinde BOŞ taş olan oyuncu taş alınca bir taş atmak zorundadır.
 * - Herkese 10 taş dağıtılır; ilk başlayan da (Uzay'daki gibi) önce desteden taş çeker.
 *   Dağıtılan elde bir figürden en çok iki taş olur.
 * - Sırası gelen desteden bir taş çeker ya da rakibin attığı son taşı alır.
 *   Taş işine yarıyorsa (çifti eksik bir figür ya da joker) ıstakaya girer, taş atmadan sıra geçer;
 *   işine yaramıyorsa (o figürün çifti zaten tamam) bir taş atar. Istaka böylece 10 taştan 20 taşa büyür.
 * - 20 taşı 10 çift olan (her figürden iki; eksikleri joker tamamlar) elini açar ve kazanır.
 * - Deste biterse atılan taşlar (her yığının en üstteki taşı yerinde kalır) karıştırılıp yeni deste olur;
 *   bu yalnızca bir kez olur. Deste yine biterse berabere, giriş ücretleri iade edilir.
 */
import { CState, CTile, discardTile, drawTile, endDraw, nextOf, prevOf, botDiscard, rng, takeDiscard } from "../match/engine";
import { PLANETS } from "../uzay/engine";

export const FIGS = [...PLANETS, "sun", "moon"] as const;
/** Çiftetelli jokeri: YILDIZ (kırmızı zemin üzerinde sarı yıldız, köşelerde J). */
export const JOKER = "jstar" as const;
/** İşe yaramayan boş taş (karavana). */
export const BLANK = "blank" as const;
export const CSYMBOLS = [...FIGS, JOKER, BLANK] as const;
export type CSym = (typeof CSYMBOLS)[number];

/** Her figürden kaç taş. */
export let COPIES = 5;
/** Joker (yıldız) sayısı. */
export const JOKERS = 2;
/** BOŞ taş sayısı. */
export const BLANKS = 14;
export const COUNT = (s: CSym) => (s === JOKER ? JOKERS : s === BLANK ? BLANKS : COPIES);
/** Yalnızca ayar ölçümü için. */
export function _tune(copies: number) { COPIES = copies; }

/** Oyuncu sayısı (2 kişilik masa). */
export const SEATS = 2;
/** Dağıtılan taş ve oyunu bitiren ıstaka. */
export const DEAL = 10;
export const HAND = 20;
/** Çift sayısı (hedef). */
export const TARGET = FIGS.length; // 10
export const VERSION = 9;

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
  const starter = Math.floor(r() * names.length);
  const hands = dealHands(tiles, names.length, DEAL);
  const players = names.map((name, i) => ({ name, bot: bots[i], rack: hands[i] }));
  return { v: VERSION, seed, players, deck: tiles, discards: players.map(() => []), current: starter, phase: "draw", turns: 0 };
}

/**
 * El dağıtma: taşlar okeydeki gibi sırayla birer birer dağıtılır; bir elde bir figürden en çok iki taş
 * olur, fazlası destede kalır. (Önce bir ele bütün taşları verilseydi, onun atladığı taşlar hep ikinci ele
 * geçer ve ikinci el biraz daha güçlü olurdu.)
 */
function dealHands(deck: CfTile[], seats: number, n: number): CfTile[][] {
  const hands: CfTile[][] = Array.from({ length: seats }, () => []);
  const m = hands.map(() => new Map<string, number>());
  for (let round = 0; round < n; round++) for (let p = 0; p < seats; p++) {
    const i = deck.findIndex((t) => t.fig === JOKER || (m[p].get(t.fig!) ?? 0) < 2);
    if (i < 0) continue;
    const [t] = deck.splice(i, 1);
    m[p].set(t.fig!, (m[p].get(t.fig!) ?? 0) + 1);
    hands[p].push(t);
  }
  return hands;
}

/** Figür taşlarının sayısı (joker ve BOŞ taş sayılmaz). */
const counts = (rack: CfTile[]) => {
  const m = new Map<string, number>();
  for (const x of rack) if (x.fig !== JOKER && x.fig !== BLANK) m.set(x.fig!, (m.get(x.fig!) ?? 0) + 1);
  return m;
};
const jokersIn = (rack: CfTile[]) => rack.filter((x) => x.fig === JOKER).length;
const hasBlank = (rack: CfTile[]) => rack.some((x) => x.fig === BLANK);

/** Tamamlanan çift sayısı: tam çiftler + jokerle tamamlanan tekler (+ iki jokerden bir çift), en çok 10. */
export function pairCount(rack: CfTile[]): number {
  const m = counts(rack);
  let full = 0, single = 0;
  for (const f of FIGS) { const c = m.get(f) ?? 0; if (c >= 2) full++; else if (c === 1) single++; }
  const j = jokersIn(rack);
  const used = Math.min(j, single);
  return Math.min(TARGET, full + used + Math.floor((j - used) / 2));
}

/**
 * Istaka geçerli mi: BOŞ taş yok, hiçbir figürden ikiden fazla yok ve en çok 20 taş (fazla taş yoksa atmaya gerek yok).
 * Elinde BOŞ taş olan oyuncu taş alınca bir taş atar (BOŞ taşı atarak ondan kurtulur).
 */
export const fits = (rack: CfTile[]) => rack.length <= HAND && !hasBlank(rack) && [...counts(rack).values()].every((n) => n <= 2);

/**
 * Taş alındıktan sonra: işe yarıyorsa (ıstaka geçerli) taş tutulur; 10 çift tamamsa oyuncu kazanır,
 * değilse taş atmadan sıra geçer. İşe yaramıyorsa oyuncu bir taş atar.
 */
function afterGain(s: CfState): CfState {
  if (!fits(s.players[s.current].rack)) return s;
  if (isComplete(s.players[s.current].rack)) { s.phase = "over"; s.winner = s.current; return s; }
  s.current = nextOf(s.current, s.players.length);
  s.turns++;
  s.phase = "draw";
  if (!s.deck.length) return endDraw(s);
  return s;
}
export { refillDeck } from "../match/engine";
export const drawCifte = (s: CfState) => { const n = drawTile(s); return n.phase === "discard" ? afterGain(n) : n; };
export const takeCifte = (s: CfState) => afterGain(takeDiscard(s));

/** 20 taş 10 çift mi (her figürden iki; eksikleri joker tamamlar)? */
export const isComplete = (rack: CfTile[]) => rack.length === HAND && pairCount(rack) === TARGET;

export const discardCifte = (s: CfState, id: number) => discardTile(s, id, isComplete);

// ---- Bilgisayar ----

/** Bu taş işe yarar mı: joker ya da ıstakada ikiden az olan bir figür. */
export const helps = (rack: CfTile[], t: CfTile) => fits([...rack, t]);

/**
 * Atılacak taş: önce BOŞ taş, sonra ikiden fazla olan figürlerin fazlası; yoksa tek kalan bir taş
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
    if (t.fig === BLANK) return t.id; // BOŞ taş işe yaramaz: önce o atılır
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
    const pile = s.discards[prevOf(s.current, s.players.length)];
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
