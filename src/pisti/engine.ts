/**
 * Pişti: 52 kâğıtlık desteyle 2 kişilik klasik kâğıt oyunu (tek deste oynanır).
 * Ortaya 4 kâğıt (3'ü kapalı, en üstteki açık) konur, herkese 4'er kâğıt dağıtılır; eller bitince yeniden 4'er dağıtılır.
 * Atılan kâğıt ortadaki en üst kâğıtla aynıysa ya da Vale (J) ise ortadaki bütün kâğıtlar alınır.
 * Ortada tek kâğıt varken aynısıyla alınırsa Pişti (10 sayı), Vale ile Vale alınırsa Vale piştisi (20 sayı).
 * Sayılar: her As ve Vale 1, sinek ikilisi 2, karo onlusu 3, en çok kâğıt alan 3 (eşitse kimse almaz).
 * Deste bitince ortada kalan kâğıtlar son alan oyuncuya gider; sayısı çok olan kazanır, eşitse berabere.
 * Kurallar hem cihazdaki oyunda hem çevrimiçi masada (sunucu) aynı fonksiyonlarla işler.
 */
import { MatchError, rng } from "../match/engine";

/** Kayıt sürümü: kurallar değişince eski kayıtlar yüklenmez. */
export const VERSION = 1;
export type Suit = "S" | "H" | "D" | "C";
export const SUITS: Suit[] = ["S", "H", "D", "C"];
/** Kâğıt: r = 1 (As) … 11 (Vale), 12 (Kız), 13 (Papaz). */
export interface Card { id: number; s: Suit; r: number }
export const JACK = 11;
export const HAND = 4;

export interface PPlayer {
  name: string;
  bot: boolean;
  hand: Card[];
  /** Aldığı kâğıtlar */
  taken: Card[];
  /** Pişti ve Vale piştisi sayısı */
  pisti: number;
  jpisti: number;
}

/** Son hamle (ekranda kâğıdın uçuşu ve "Pişti!" yazısı için). */
export interface PMove { seat: number; card: Card; took: number; pisti: 0 | 10 | 20 }

export interface PState {
  v: number;
  seed: number;
  players: PPlayer[];
  deck: Card[];
  /** Ortadaki kâğıtlar (son atılan en sonda); ilk 3'ü (closed kadar) kapalıdır. */
  pile: Card[];
  /** Ortadaki kapalı kâğıt sayısı (masa açılışındaki 3 kâğıt, alınınca 0) */
  closed: number;
  current: number;
  phase: "play" | "over";
  /** Kazanan; null = berabere */
  winner?: number | null;
  turns: number;
  /** Son alan oyuncu (deste bitince ortada kalanlar ona gider) */
  lastTaker: number | null;
  last: PMove | null;
  /** Kaçıncı dağıtım (1 … 6) */
  round: number;
}

const clone = <S,>(s: S): S => structuredClone(s);

export function newDeck(): Card[] {
  const d: Card[] = [];
  let id = 1;
  for (const s of SUITS) for (let r = 1; r <= 13; r++) d.push({ id: id++, s, r });
  return d;
}

function shuffle<T>(a: T[], rand: () => number): T[] {
  const x = a.slice();
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x;
}

/** Yeni oyun: ortaya 4 kâğıt (en üstteki Vale olamaz), herkese 4 kâğıt. İlk oynayan 0 (masa açan dağıtır, karşısı başlar). */
export function newPisti(names: string[], bots: boolean[], seed: number): PState {
  const rand = rng(seed);
  const deck = shuffle(newDeck(), rand);
  // Ortadaki açık kâğıt Vale çıkarsa destenin ortasına sokulur, yerine yenisi açılır
  let pile = deck.splice(0, 4);
  while (pile[3].r === JACK) {
    const j = pile.pop()!;
    deck.splice(Math.floor(deck.length / 2), 0, j);
    pile = [...pile, deck.shift()!];
  }
  const players: PPlayer[] = names.map((name, i) => ({ name, bot: bots[i], hand: deck.splice(0, HAND), taken: [], pisti: 0, jpisti: 0 }));
  return { v: VERSION, seed, players, deck, pile, closed: 3, current: 0, phase: "play", winner: undefined, turns: 0, lastTaker: null, last: null, round: 1 };
}

/** Kâğıdın sayısı (As, Vale 1; sinek 2'li 2; karo 10'lu 3). */
export function cardPoints(c: Card): number {
  if (c.s === "C" && c.r === 2) return 2;
  if (c.s === "D" && c.r === 10) return 3;
  return c.r === 1 || c.r === JACK ? 1 : 0;
}

/** Oyuncuların sayıları: kâğıt sayıları + piştiler + en çok kâğıt alana 3 (oyun bitince ya da şimdiye kadarki). */
export function scores(s: PState): { cards: number; points: number; pisti: number; most: number; total: number }[] {
  const counts = s.players.map((p) => p.taken.length);
  const max = Math.max(...counts);
  const leaders = counts.filter((c) => c === max).length;
  return s.players.map((p, i) => {
    const points = p.taken.reduce((a, c) => a + cardPoints(c), 0);
    const pisti = p.pisti * 10 + p.jpisti * 20;
    // En çok kâğıt 3 sayı: yalnızca oyun bitince (deste paylaşılmış olur); eşitlikte kimse almaz
    const most = s.phase === "over" && max > 0 && leaders === 1 && counts[i] === max ? 3 : 0;
    return { cards: p.taken.length, points, pisti, most, total: points + pisti + most };
  });
}

/** Atılan kâğıt ortadakileri alır mı (aynı değer ya da Vale; ortada kâğıt olmalı). */
export const takes = (pile: Card[], c: Card) => pile.length > 0 && (c.r === pile[pile.length - 1].r || c.r === JACK);

/** Kâğıt atma: ortadakileri alırsa alır (pişti sayılır), eller bitince yeniden dağıtılır, deste bitince oyun biter. */
export function playCard(state: PState, cardId: number): PState {
  if (state.phase !== "play") throw new MatchError("notNow");
  const s = clone(state);
  const me = s.current;
  const p = s.players[me];
  const k = p.hand.findIndex((c) => c.id === cardId);
  if (k < 0) throw new MatchError("noTile");
  const [card] = p.hand.splice(k, 1);
  let move: PMove = { seat: me, card, took: 0, pisti: 0 };
  if (takes(s.pile, card)) {
    const top = s.pile[s.pile.length - 1];
    // Pişti: ortada tek (açık) kâğıt varken aynısıyla alınır; Vale ile Vale alınırsa 20
    const pisti: 0 | 10 | 20 = s.pile.length === 1 && top.r === card.r ? (card.r === JACK ? 20 : 10) : 0;
    if (pisti === 20) p.jpisti++;
    else if (pisti === 10) p.pisti++;
    p.taken.push(...s.pile, card);
    move = { seat: me, card, took: s.pile.length + 1, pisti };
    s.pile = [];
    s.closed = 0;
    s.lastTaker = me;
  } else {
    s.pile.push(card);
  }
  s.last = move;
  s.turns++;
  s.current = (me + 1) % s.players.length;
  if (s.players.every((x) => x.hand.length === 0)) {
    if (s.deck.length >= HAND * s.players.length) {
      // Yeni dağıtım: masa açılışındaki gibi herkese 4'er kâğıt (ortaya kâğıt konmaz)
      for (const x of s.players) x.hand = s.deck.splice(0, HAND);
      s.round++;
    } else {
      // Deste bitti: ortada kalanlar son alana gider, oyun biter
      if (s.pile.length && s.lastTaker !== null) s.players[s.lastTaker].taken.push(...s.pile);
      if (s.pile.length) s.pile = [];
      s.closed = 0;
      s.phase = "over";
      const sc = scores(s).map((x) => x.total);
      const best = Math.max(...sc);
      s.winner = sc.filter((x) => x === best).length > 1 ? null : sc.indexOf(best);
    }
  }
  return s;
}

/** Bilgisayarın seçtiği kâğıt (süre dolunca oyuncu için de bu oynanır). */
export function botCard(s: PState): Card {
  const hand = s.players[s.current].hand;
  const top = s.pile[s.pile.length - 1];
  // Açıkta görülen kâğıtlar (alınanlar ve ortadaki açık olanlar): rakibin elinde olma olasılığı düşük değerler
  const seen = new Map<number, number>();
  for (const x of s.players) for (const c of x.taken) seen.set(c.r, (seen.get(c.r) ?? 0) + 1);
  s.pile.slice(s.closed).forEach((c) => seen.set(c.r, (seen.get(c.r) ?? 0) + 1));
  for (const c of hand) seen.set(c.r, (seen.get(c.r) ?? 0) + 1);
  const pileValue = s.pile.reduce((a, c) => a + cardPoints(c), 0);
  // 1) Aynı değerle al (pişti fırsatı en değerli); Vale'yi saklamak için önce Vale olmayan
  if (top) {
    const same = hand.filter((c) => c.r === top.r && c.r !== JACK);
    if (same.length) return same.sort((a, b) => cardPoints(b) - cardPoints(a))[0];
    const jacks = hand.filter((c) => c.r === JACK);
    // 2) Vale ile al: ortada Vale varsa (Vale piştisi) ya da ortada çok kâğıt / sayı varsa
    if (jacks.length && (top.r === JACK || s.pile.length >= 4 || pileValue >= 2 || hand.length === 1)) return jacks[0];
  }
  // 3) Ortaya at: rakibe pişti vermemek için çok görülmüş değer, sayısı olmayan ve Vale olmayan kâğıt
  const rest = hand.filter((c) => c.r !== JACK);
  const pool = rest.length ? rest : hand;
  return pool.slice().sort((a, b) => cardPoints(a) - cardPoints(b) || (seen.get(b.r) ?? 0) - (seen.get(a.r) ?? 0))[0];
}

export const botStep = (s: PState) => playCard(s, botCard(s).id);
export const autoStep = botStep;
