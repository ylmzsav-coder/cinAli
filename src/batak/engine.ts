/**
 * Batak (ihaleli, tekli): 52 kâğıtlık desteyle 4 kişi; herkese 13 kâğıt.
 * İhale: dağıtanın sağındaki oyuncudan başlayarak herkes bir kez söyler: en az 4 el ya da Pas; her söz öncekinden büyük olmalı.
 * Herkes pas derse dağıtan 4 ile ihaleyi almak zorundadır. İhaleyi alan kozu seçer ve ilk kâğıdı o atar.
 * Kurallar: yerdeki rengi izlemek zorunlu; izlerken yerdekinden büyük kâğıdı varsa yükseltmek zorunlu (el kozlanmışsa
 * aynı renkten herhangi biri). Renk yoksa koz atmak zorunlu (yerde koz varsa ondan büyüğü varsa onu). Koz yoksa her kâğıt atılır.
 * Koz, biri renk tutamayıp koz atana kadar (koz "açılana" kadar) elin ilk kâğıdı olarak atılamaz (elde yalnızca koz kalmadıysa).
 * El: en büyük koz, koz yoksa yerdeki rengin en büyüğü alır; alan bir sonraki eli başlatır.
 * Sayı: ihaleyi alan, ihalesi kadar ya da fazla el aldıysa aldığı el kadar sayı alır; alamadıysa ihalesi kadar düşer (batar).
 * Diğerleri aldıkları el kadar sayı alır. 4 el (herkes bir kez dağıtır) oynanır; en çok sayısı olan kazanır, eşitlikte berabere.
 */
import { MatchError, rng } from "../match/engine";

/** Kayıt sürümü: kurallar değişince eski kayıtlar yüklenmez. */
export const VERSION = 1;
export type Suit = "S" | "H" | "D" | "C";
export const SUITS: Suit[] = ["S", "H", "D", "C"];
/** Kâğıt: r = 1 (As) … 11 (Vale), 12 (Kız), 13 (Papaz); Batak'ta As en büyüktür. */
export interface Card { id: number; s: Suit; r: number }
export const PLAYERS = 4;
export const HAND = 13;
export const MIN_BID = 4;
/** Oyun kaç el sürer (herkes bir kez dağıtır). */
export const ROUNDS = 4;

/** Kâğıdın gücü: As 14, Papaz 13 … 2. */
export const power = (c: Card) => (c.r === 1 ? 14 : c.r);

export interface BPlayer {
  name: string;
  bot: boolean;
  hand: Card[];
  /** Bu elde söylediği: null = sıra gelmedi, 0 = pas */
  bid: number | null;
  /** Bu elde aldığı el sayısı */
  tricks: number;
  /** Toplam sayı */
  score: number;
}

export interface Play { seat: number; card: Card }
/** Biten elin dökümü (sonuç penceresi için). */
export interface HandResult { bidder: number; bid: number; trump: Suit; tricks: number[]; delta: number[] }

export interface BState {
  v: number;
  seed: number;
  players: BPlayer[];
  dealer: number;
  /** Kaçıncı el (1 … ROUNDS) */
  round: number;
  phase: "bid" | "trump" | "play" | "handEnd" | "over";
  current: number;
  /** En yüksek ihale ve sahibi */
  bid: number;
  bidder: number | null;
  trump: Suit | null;
  trumpBroken: boolean;
  /** Yerdeki kâğıtlar (atılış sırasıyla) */
  trick: Play[];
  /** Son tamamlanan el ve alanı (ekranda kısa süre görünür) */
  lastTrick: Play[] | null;
  lastWinner: number | null;
  /** Bu elde oynanan bütün kâğıtlar (bilgisayar sayar) */
  played: Card[];
  turns: number;
  results: HandResult[];
  /** Kazanan; null = berabere */
  winner?: number | null;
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

/** Eldeki kâğıtlar: renk renk (♠ ♥ ♣ ♦), her rengin içinde büyükten küçüğe. */
export function sortHand(h: Card[]): Card[] {
  const order: Record<Suit, number> = { S: 0, H: 1, C: 2, D: 3 };
  return h.slice().sort((a, b) => order[a.s] - order[b.s] || power(b) - power(a));
}

/** Sıradaki oyuncu: oyun sağa doğru (saatin tersine) döner. */
export const nextSeat = (i: number) => (i + 1) % PLAYERS;

function deal(s: BState) {
  const rand = rng(s.seed * 31 + s.round * 7919);
  const deck = shuffle(newDeck(), rand);
  s.players.forEach((p, i) => {
    p.hand = sortHand(deck.slice(i * HAND, (i + 1) * HAND));
    p.bid = null;
    p.tricks = 0;
  });
  s.phase = "bid";
  s.current = nextSeat(s.dealer);
  s.bid = 0;
  s.bidder = null;
  s.trump = null;
  s.trumpBroken = false;
  s.trick = [];
  s.lastTrick = null;
  s.lastWinner = null;
  s.played = [];
}

/** Yeni oyun: 4 oyuncu, ilk eli 3. koltuk dağıtır (ihaleye 0 = biz başlarız). */
export function newBatak(names: string[], bots: boolean[], seed: number): BState {
  const s: BState = {
    v: VERSION, seed, dealer: PLAYERS - 1, round: 1, phase: "bid", current: 0, bid: 0, bidder: null, trump: null, trumpBroken: false,
    trick: [], lastTrick: null, lastWinner: null, played: [], turns: 0, results: [], winner: undefined,
    players: names.map((name, i) => ({ name, bot: bots[i], hand: [], bid: null, tricks: 0, score: 0 })),
  };
  deal(s);
  return s;
}

/** Söylenebilecek en küçük ihale (öncekinden bir fazla, en az 4). */
export const minBid = (s: Pick<BState, "bid">) => Math.max(MIN_BID, s.bid + 1);
/** Pas diyebilir mi: herkes pas dediyse dağıtan diyemez. */
export const canPass = (s: Pick<BState, "current" | "dealer" | "bidder">) => !(s.current === s.dealer && s.bidder === null);

/** İhale: n = 0 pas, değilse minBid … 13. */
export function placeBid(state: BState, n: number): BState {
  if (state.phase !== "bid") throw new MatchError("notNow");
  const s = clone(state);
  const me = s.current;
  if (n === 0) {
    if (!canPass(s)) throw new MatchError("mustBid");
  } else if (!Number.isInteger(n) || n < minBid(s) || n > HAND) throw new MatchError("badBid");
  s.players[me].bid = n;
  if (n > 0) { s.bid = n; s.bidder = me; }
  s.turns++;
  if (me === s.dealer) {
    // Herkes söyledi: ihaleyi alan kozu seçer
    s.phase = "trump";
    s.current = s.bidder!;
  } else s.current = nextSeat(me);
  return s;
}

/** Koz seçimi (ihaleyi alan); ilk kâğıdı da o atar. */
export function chooseTrump(state: BState, suit: Suit): BState {
  if (state.phase !== "trump") throw new MatchError("notNow");
  if (!SUITS.includes(suit)) throw new MatchError("badSuit");
  const s = clone(state);
  s.trump = suit;
  s.phase = "play";
  s.current = s.bidder!;
  s.turns++;
  return s;
}

/** Yerdeki eli şu an alan kâğıt. */
export function winningPlay(trick: Play[], trump: Suit | null): Play | null {
  if (!trick.length) return null;
  let best = trick[0];
  for (const p of trick.slice(1)) {
    const b = best.card, c = p.card;
    if (c.s === b.s ? power(c) > power(b) : c.s === trump && b.s !== trump) best = p;
  }
  return best;
}

/** Atılabilecek kâğıtlar (kurallara göre). */
export const legalCards = (s: BState, seat = s.current): Card[] => legalFrom(s, s.players[seat].hand);
/** Aynı kural, açık görünüm ve kendi eliyle (çevrimiçi masada istemci başkasının elini bilmez). */
export function legalFrom(s: Pick<BState, "phase" | "trick" | "trump" | "trumpBroken">, hand: Card[]): Card[] {
  if (s.phase !== "play") return [];
  if (!s.trick.length) {
    if (!s.trumpBroken) {
      const non = hand.filter((c) => c.s !== s.trump);
      if (non.length) return non;
    }
    return hand;
  }
  const led = s.trick[0].card.s;
  const follow = hand.filter((c) => c.s === led);
  const trumped = led !== s.trump && s.trick.some((p) => p.card.s === s.trump);
  if (follow.length) {
    if (trumped) return follow;
    const best = Math.max(...s.trick.filter((p) => p.card.s === led).map((p) => power(p.card)));
    const higher = follow.filter((c) => power(c) > best);
    return higher.length ? higher : follow;
  }
  const trumps = hand.filter((c) => c.s === s.trump);
  if (trumps.length) {
    const inTrick = s.trick.filter((p) => p.card.s === s.trump).map((p) => power(p.card));
    const best = inTrick.length ? Math.max(...inTrick) : 0;
    const higher = trumps.filter((c) => power(c) > best);
    return higher.length ? higher : trumps;
  }
  return hand;
}

/** Elin sonunda sayılar. */
function scoreHand(s: BState) {
  const bidder = s.bidder!;
  const tricks = s.players.map((p) => p.tricks);
  const delta = s.players.map((p, i) => (i === bidder ? (p.tricks >= s.bid ? p.tricks : -s.bid) : p.tricks));
  s.players.forEach((p, i) => (p.score += delta[i]));
  s.results.push({ bidder, bid: s.bid, trump: s.trump!, tricks, delta });
  if (s.round >= ROUNDS) {
    s.phase = "over";
    const sc = s.players.map((p) => p.score);
    const best = Math.max(...sc);
    s.winner = sc.filter((x) => x === best).length > 1 ? null : sc.indexOf(best);
  } else s.phase = "handEnd";
}

/** Kâğıt atma: kurala uymayan kâğıt atılamaz; 4 kâğıt inince eli büyük kâğıt alır. */
export function playCard(state: BState, cardId: number): BState {
  if (state.phase !== "play") throw new MatchError("notNow");
  const s = clone(state);
  const me = s.current;
  const p = s.players[me];
  const k = p.hand.findIndex((c) => c.id === cardId);
  if (k < 0) throw new MatchError("noTile");
  if (!legalCards(s, me).some((c) => c.id === cardId)) throw new MatchError("batakRule");
  const [card] = p.hand.splice(k, 1);
  if (card.s === s.trump) s.trumpBroken = true;
  s.trick.push({ seat: me, card });
  s.played.push(card);
  s.turns++;
  if (s.trick.length < PLAYERS) { s.current = nextSeat(me); return s; }
  const w = winningPlay(s.trick, s.trump)!.seat;
  s.players[w].tricks++;
  s.lastTrick = s.trick;
  s.lastWinner = w;
  s.trick = [];
  s.current = w;
  if (s.players.every((x) => x.hand.length === 0)) scoreHand(s);
  return s;
}

/** Sonraki el: dağıtan bir sağa kayar, kâğıtlar yeniden dağıtılır. */
export function nextHand(state: BState): BState {
  if (state.phase !== "handEnd") throw new MatchError("notNow");
  const s = clone(state);
  s.round++;
  s.dealer = nextSeat(s.dealer);
  deal(s);
  s.turns++;
  return s;
}

// ——— Bilgisayar ———

/** Elin kaç el alacağının kabaca tahmini (en uzun renk koz sayılarak). */
export function estimate(hand: Card[]): { tricks: number; trump: Suit } {
  let bestSuit: Suit = "S", bestScore = -1;
  for (const s of SUITS) {
    const cs = hand.filter((c) => c.s === s);
    const sc = cs.length * 2 + cs.reduce((a, c) => a + Math.max(0, power(c) - 9), 0);
    if (sc > bestScore) { bestScore = sc; bestSuit = s; }
  }
  let t = 0;
  for (const s of SUITS) {
    const cs = hand.filter((c) => c.s === s).map(power).sort((a, b) => b - a);
    const n = cs.length;
    if (cs.includes(14)) t += 1;
    if (cs.includes(13)) t += n >= 2 ? (cs.includes(14) ? 0.9 : 0.6) : 0.2;
    if (cs.includes(12)) t += n >= 3 ? 0.4 : 0.1;
    if (s === bestSuit) {
      t += Math.max(0, n - 3) * 0.9;
      if (cs.includes(11) && n >= 4) t += 0.3;
    } else if (n <= 1) t += 0.4; // kısa renk: koz kesme fırsatı
  }
  return { tricks: Math.round(t), trump: bestSuit };
}

export function botBid(s: BState): number {
  const est = estimate(s.players[s.current].hand).tricks;
  const need = minBid(s);
  if (est >= need) return need;
  return canPass(s) ? 0 : need;
}

export const botTrump = (s: BState): Suit => estimate(s.players[s.current].hand).trump;

/** Kâğıt rengindeki en büyük kalan kâğıt mı (oynananlar ve kendi eli sayılır). */
function isMaster(s: BState, c: Card): boolean {
  const gone = new Set(s.played.map((x) => x.id));
  for (const x of s.players[s.current].hand) gone.add(x.id);
  for (let r = power(c) + 1; r <= 14; r++) {
    const id = SUITS.indexOf(c.s) * 13 + (r === 14 ? 1 : r);
    if (!gone.has(id)) return false;
  }
  return true;
}

export function botCard(s: BState): Card {
  const legal = legalCards(s);
  const low = (cs: Card[]) => cs.slice().sort((a, b) => (a.s === s.trump ? 1 : 0) - (b.s === s.trump ? 1 : 0) || power(a) - power(b))[0];
  if (!s.trick.length) {
    const masters = legal.filter((c) => isMaster(s, c));
    const nonTrumpMaster = masters.filter((c) => c.s !== s.trump);
    if (nonTrumpMaster.length) return nonTrumpMaster[0];
    // İhaleyi alan, kozu çoksa kozları çeker
    if (s.current === s.bidder && masters.length) return masters[0];
    return low(legal);
  }
  const beats = legal.filter((c) => winningPlay([...s.trick, { seat: s.current, card: c }], s.trump)!.seat === s.current);
  if (beats.length) {
    const sorted = beats.slice().sort((a, b) => (a.s === s.trump ? 1 : 0) - (b.s === s.trump ? 1 : 0) || power(a) - power(b));
    // Son oynayansa en küçüğüyle alır; değilse sağlam (en büyük kalan) kâğıt varsa onu, yoksa en küçüğünü
    if (s.trick.length === PLAYERS - 1) return sorted[0];
    const sure = sorted.filter((c) => isMaster(s, c) || c.s === s.trump);
    return sure[0] ?? sorted[0];
  }
  return low(legal);
}

/** Bilgisayarın (ya da süresi dolan oyuncunun) bir adımı. */
export function botStep(s: BState): BState {
  if (s.phase === "bid") return placeBid(s, botBid(s));
  if (s.phase === "trump") return chooseTrump(s, botTrump(s));
  if (s.phase === "play") return playCard(s, botCard(s).id);
  return s;
}
