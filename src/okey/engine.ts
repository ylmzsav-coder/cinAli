/**
 * Rakamlı Okey ve 101 Okey (4 kişi; kullanıcının isteği, Aralık 2026: Word 101 masalarının yerine).
 *
 * Taşlar: 1–13, dört renk (sarı, mavi, kırmızı, siyah), her taştan 2 → 104 + 2 sahte okey = 106.
 * Gösterge açılır; okey, göstergenin bir üstüdür (aynı renk; 13'ün üstü 1). Okey her taşın yerine geçer;
 * sahte okey, okey taşının yerine (o renk ve sayı) geçer.
 * Per: aynı renkte ardışık en az 3 taş (12-13-1 olur, 13-1-2 olmaz) ya da aynı sayıda farklı renkte 3–4 taş.
 *
 * Okey: dağıtan 15, diğerleri 14 taş alır. Sırası gelen ortadan ya da soldakinin attığı taştan çeker, bir taş atar.
 * Elindeki 14 taşın hepsi per (ya da 7 çift) olunca 15. taşı atarak biter.
 * 101: dağıtan 22, diğerleri 21 taş alır. El açmak için perlerin toplamı en az 101 olmalı (ya da 5 çift).
 * Açan oyuncu sonraki turlarda yeni per açabilir, masadaki perlere taş işleyebilir. Elindeki bütün taşları
 * bitiren kazanır. Deste biterse eli en az ceza puanı kalan kazanır (açmayan 202 ceza sayılır).
 * Tek el oynanır; kazanan masanın ödülünü alır.
 */
export const VERSION = 1;

export type Mode = "okey" | "101";
export type Seat = 0 | 1 | 2 | 3;
export interface Tile { id: number; c: number; n: number; fake?: boolean } // c: 0 sarı, 1 mavi, 2 kırmızı, 3 siyah
export interface Meld { tiles: Tile[]; kind: "run" | "set" | "pair"; owner: Seat }

export interface Player {
  name: string;
  bot: boolean;
  hand: Tile[];
  /** Attığı taşlar (son atılan en üstte) */
  discards: Tile[];
  opened: boolean;
  openedPairs?: boolean;
}

export interface OState {
  v: number;
  mode: Mode;
  seed: number;
  players: Player[];
  deck: Tile[];
  indicator: Tile;
  okey: { c: number; n: number };
  current: Seat;
  /** "draw": taş çekecek; "discard": taş atacak */
  step: "draw" | "discard";
  phase: "play" | "over";
  melds: Meld[];
  /** Bu tur yerden alınan taş (101: almak için o tur açmak gerekir) */
  tookDiscard?: number;
  winner: Seat | null;
  reason?: "finish" | "deck";
  penalties?: number[];
  turns: number;
  last?: { seat: Seat; kind: "draw-deck" | "draw-discard" | "discard" | "open" | "lay"; tile?: Tile };
}

const HAND = { okey: 14, "101": 21 } as const;

function rng(seed: number) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

export function newGame(mode: Mode, names: string[], seed: number): OState {
  const r = rng(seed * 7 + 3);
  const tiles: Tile[] = [];
  let id = 0;
  for (let k = 0; k < 2; k++) for (let c = 0; c < 4; c++) for (let n = 1; n <= 13; n++) tiles.push({ id: id++, c, n });
  tiles.push({ id: id++, c: -1, n: 0, fake: true }, { id: id++, c: -1, n: 0, fake: true });
  for (let i = tiles.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [tiles[i], tiles[j]] = [tiles[j], tiles[i]]; }
  // Gösterge sahte okey olamaz
  const gi = tiles.findIndex((t) => !t.fake);
  const indicator = tiles.splice(gi, 1)[0];
  const okey = { c: indicator.c, n: indicator.n === 13 ? 1 : indicator.n + 1 };
  const dealer = Math.floor(r() * 4) as Seat;
  const players: Player[] = names.map((name, i) => ({ name, bot: i !== 0, hand: [], discards: [], opened: false }));
  for (let i = 0; i < 4; i++) players[i].hand = tiles.splice(0, HAND[mode] + (i === dealer ? 1 : 0));
  return { v: VERSION, mode, seed, players, deck: tiles, indicator, okey, current: dealer, step: "discard", phase: "play", melds: [], winner: null, turns: 0 };
}

// ---------------- Taş değerleri ----------------

export const isWild = (t: Tile, okey: { c: number; n: number }) => !t.fake && t.c === okey.c && t.n === okey.n;
/** Sahte okey, okey taşının yerine geçer. */
export const real = (t: Tile, okey: { c: number; n: number }) => (t.fake ? { c: okey.c, n: okey.n } : { c: t.c, n: t.n });

/** Perin taşlarının temsil ettiği sayılar (okeyler dahil) ve per türü; geçersizse null. */
export function meldInfo(tiles: Tile[], okey: { c: number; n: number }): { kind: "run" | "set"; values: number[] } | null {
  if (tiles.length < 3) return null;
  const wild = tiles.filter((t) => isWild(t, okey)).length;
  const norm = tiles.filter((t) => !isWild(t, okey)).map((t) => real(t, okey));
  if (!norm.length) return null;
  // Aynı sayı, farklı renk (3–4)
  if (tiles.length <= 4 && norm.every((x) => x.n === norm[0].n) && new Set(norm.map((x) => x.c)).size === norm.length) {
    return { kind: "set", values: tiles.map(() => norm[0].n) };
  }
  // Aynı renk, ardışık (1, 13'ten sonra 14 olarak da gelebilir)
  if (!norm.every((x) => x.c === norm[0].c)) return null;
  for (const high of [false, true]) {
    const ns = norm.map((x) => (high && x.n === 1 ? 14 : x.n)).sort((a, b) => a - b);
    if (new Set(ns).size !== ns.length) continue;
    const span = ns[ns.length - 1] - ns[0] + 1;
    const gaps = span - ns.length;
    if (gaps > wild) continue;
    const extra = wild - gaps; // kalan okeyler uçlara
    let lo = ns[0], hi = ns[ns.length - 1];
    let e = extra;
    while (e > 0 && hi < (high ? 14 : 13)) { hi++; e--; }
    while (e > 0 && lo > 1) { lo--; e--; }
    if (e > 0) continue;
    if (!high && hi > 13) continue;
    if (high && lo < 2 && ns.includes(14)) { /* 13-1-2 olmaz */ if (lo === 1) continue; }
    const values: number[] = [];
    for (let v = lo; v <= hi; v++) values.push(v === 14 ? 1 : v);
    return { kind: "run", values };
  }
  return null;
}
export const meldPoints = (tiles: Tile[], okey: { c: number; n: number }) => { const m = meldInfo(tiles, okey); return m ? m.values.reduce((a, b) => a + b, 0) : 0; };

/** Çift: aynı iki taş (okey her taşla çift olur). */
export function isPair(a: Tile, b: Tile, okey: { c: number; n: number }) {
  if (isWild(a, okey) || isWild(b, okey)) return true;
  const x = real(a, okey), y = real(b, okey);
  return x.c === y.c && x.n === y.n;
}

// ---------------- Per arama ----------------

const keyOf = (ts: Tile[]) => ts.map((t) => t.id).sort((a, b) => a - b).join(",");

/** Bu taş için olası perler (taş perde ilk "en küçük" taş olarak). */
function meldsWith(first: Tile, rest: Tile[], wilds: Tile[], okey: { c: number; n: number }): Tile[][] {
  const out: Tile[][] = [];
  const f = real(first, okey);
  // Aynı sayı
  const sameN = rest.filter((t) => { const x = real(t, okey); return x.n === f.n && x.c !== f.c; });
  const byColor = new Map<number, Tile>();
  for (const t of sameN) { const c = real(t, okey).c; if (!byColor.has(c)) byColor.set(c, t); }
  const others = [...byColor.values()];
  const subsets = (arr: Tile[]): Tile[][] => arr.reduce<Tile[][]>((acc, x) => [...acc, ...acc.map((s) => [...s, x])], [[]]);
  for (const s of subsets(others)) {
    for (let w = 0; w <= Math.min(wilds.length, 2); w++) {
      const size = 1 + s.length + w;
      if (size >= 3 && size <= 4) out.push([first, ...s, ...wilds.slice(0, w)]);
    }
  }
  // Ardışık: first en küçük gerçek taş (aşağısındaki yerler yalnızca okeyle dolar); pencere [lo, hi]
  const pool = rest.filter((t) => real(t, okey).c === f.c);
  for (const high of [false, true]) {
    const fn = high ? (f.n === 1 ? 14 : -1) : f.n;
    if (fn < 0) continue;
    const top = high ? 14 : 13;
    for (let lo = Math.max(1, fn - wilds.length); lo <= fn; lo++) {
      for (let hi = Math.max(lo + 2, fn); hi <= top; hi++) {
        const taken = new Set<number>();
        const seq: Tile[] = [];
        let w = 0, ok = true;
        for (let v = lo; v <= hi; v++) {
          if (v === fn) { seq.push(first); continue; }
          const want = v === 14 ? 1 : v;
          const t = v > fn ? pool.find((x) => !taken.has(x.id) && real(x, okey).n === want) : undefined;
          if (t) { taken.add(t.id); seq.push(t); }
          else if (w < wilds.length) { seq.push(wilds[w]); w++; }
          else { ok = false; break; }
        }
        if (!ok) break; // daha uzun pencere de olmaz
        out.push(seq);
      }
    }
  }
  // Geçerli olanlar (tekrarsız)
  const seen = new Set<string>();
  return out.filter((m) => { const k = keyOf(m); if (seen.has(k) || !meldInfo(m, okey)) return false; seen.add(k); return true; });
}

/** Taşların hepsi perlere bölünebiliyor mu (Okey bitişi). */
export function allMelds(tiles: Tile[], okey: { c: number; n: number }): Tile[][] | null {
  const memo = new Map<string, Tile[][] | null>();
  const go = (ts: Tile[]): Tile[][] | null => {
    if (!ts.length) return [];
    const k = keyOf(ts);
    if (memo.has(k)) return memo.get(k)!;
    const wilds = ts.filter((t) => isWild(t, okey));
    const norm = ts.filter((t) => !isWild(t, okey)).sort((a, b) => real(a, okey).c - real(b, okey).c || real(a, okey).n - real(b, okey).n);
    let res: Tile[][] | null = null;
    if (!norm.length) res = wilds.length >= 3 ? [wilds] : null;
    else {
      const first = norm[0];
      for (const m of meldsWith(first, norm.slice(1), wilds, okey)) {
        const ids = new Set(m.map((t) => t.id));
        const sub = go(ts.filter((t) => !ids.has(t.id)));
        if (sub) { res = [m, ...sub]; break; }
      }
    }
    memo.set(k, res);
    return res;
  };
  return go(tiles);
}

/** 7 çift (okey her taşla çift olur). */
export function pairsOf(tiles: Tile[], okey: { c: number; n: number }): Tile[][] {
  const wild = tiles.filter((t) => isWild(t, okey));
  const norm = tiles.filter((t) => !isWild(t, okey));
  const used = new Set<number>();
  const pairs: Tile[][] = [];
  for (const a of norm) {
    if (used.has(a.id)) continue;
    const b = norm.find((x) => x.id !== a.id && !used.has(x.id) && isPair(a, x, okey));
    if (b) { used.add(a.id); used.add(b.id); pairs.push([a, b]); }
  }
  for (const a of norm) { if (used.has(a.id) || !wild.length) continue; const w = wild.shift()!; used.add(a.id); pairs.push([a, w]); }
  while (wild.length >= 2) pairs.push([wild.shift()!, wild.shift()!]);
  return pairs;
}

/** Okey: 14 taş bitiyor mu (perler ya da 7 çift). */
export function canFinishOkey(tiles: Tile[], okey: { c: number; n: number }): boolean {
  if (tiles.length !== 14) return false;
  if (pairsOf(tiles, okey).length === 7) return true;
  return !!allMelds(tiles, okey);
}

/** En yüksek puanlı per seçimi (101 açma ve bilgisayar için); taşların bir kısmı elde kalabilir. */
export function bestMelds(tiles: Tile[], okey: { c: number; n: number }, budget = 60000): { melds: Tile[][]; points: number } {
  let nodes = 0;
  const memo = new Map<string, { melds: Tile[][]; points: number }>();
  const go = (ts: Tile[]): { melds: Tile[][]; points: number } => {
    const wilds = ts.filter((t) => isWild(t, okey));
    const norm = ts.filter((t) => !isWild(t, okey)).sort((a, b) => real(a, okey).c - real(b, okey).c || real(a, okey).n - real(b, okey).n);
    if (!norm.length || ++nodes > budget) return { melds: [], points: 0 };
    const k = keyOf(ts);
    const m0 = memo.get(k);
    if (m0) return m0;
    const first = norm[0];
    // ilk taşı kullanma
    let best = go(ts.filter((t) => t.id !== first.id));
    for (const m of meldsWith(first, norm.slice(1), wilds, okey)) {
      const ids = new Set(m.map((t) => t.id));
      const sub = go(ts.filter((t) => !ids.has(t.id)));
      const p = meldPoints(m, okey) + sub.points;
      if (p > best.points) best = { melds: [m, ...sub.melds], points: p };
    }
    memo.set(k, best);
    return best;
  };
  return go(tiles);
}

/** Taş masadaki pere işlenebilir mi; olursa yeni per. */
export function attach(meld: Tile[], t: Tile, okey: { c: number; n: number }): Tile[] | null {
  const info = meldInfo(meld, okey);
  if (!info) return null;
  if (info.kind === "set") return meld.length < 4 && meldInfo([...meld, t], okey) ? [...meld, t] : null;
  for (const cand of [[t, ...meld], [...meld, t]]) {
    const i = meldInfo(cand, okey);
    if (i && i.kind === "run") return cand;
  }
  return null;
}

// ---------------- Ceza (101) ----------------
export const handSum = (tiles: Tile[], okey: { c: number; n: number }) => tiles.reduce((a, t) => a + (isWild(t, okey) ? 0 : real(t, okey).n), 0);

// ---------------- Hamleler ----------------

const prevSeat = (s: Seat) => ((s + 3) % 4) as Seat;
const nextSeat = (s: Seat) => ((s + 1) % 4) as Seat;
export const leftOf = prevSeat;
const clone = (st: OState): OState => ({ ...st, players: st.players.map((p) => ({ ...p, hand: p.hand.slice(), discards: p.discards.slice() })), deck: st.deck.slice(), melds: st.melds.map((m) => ({ ...m, tiles: m.tiles.slice() })) });

/** Soldakinin attığı son taş (alınabilir). */
export const takeable = (st: OState): Tile | undefined => { const d = st.players[prevSeat(st.current)].discards; return d[d.length - 1]; };

export function drawDeck(st: OState): OState {
  if (st.phase !== "play" || st.step !== "draw") throw new Error("notYourTurn");
  const n = clone(st);
  const t = n.deck.shift();
  if (!t) return endByDeck(n);
  n.players[n.current].hand.push(t);
  n.step = "discard";
  n.tookDiscard = undefined;
  n.last = { seat: n.current, kind: "draw-deck" };
  return n;
}

/** 101'de yerden almak için: açmışsa her zaman; açmamışsa bu taşla açabilecekse. */
export function canTakeDiscard(st: OState): boolean {
  const t = takeable(st);
  if (!t || st.step !== "draw" || st.phase !== "play") return false;
  if (st.mode === "okey") return true;
  const p = st.players[st.current];
  if (p.opened) return true;
  // Açmamış oyuncu yerdeki taşı ancak o taşla açabilecekse alır: 101 sayı ya da en az 5 çift
  const h = [...p.hand, t];
  return bestMelds(h, st.okey).points >= 101 || pairsOf(h, st.okey).filter((g) => g.length === 2).length >= 5;
}

export function drawDiscard(st: OState): OState {
  if (!canTakeDiscard(st)) throw new Error("cantTake");
  const n = clone(st);
  const from = n.players[prevSeat(n.current)];
  const t = from.discards.pop()!;
  n.players[n.current].hand.push(t);
  n.step = "discard";
  n.tookDiscard = st.mode === "101" && !st.players[st.current].opened ? t.id : undefined;
  n.last = { seat: n.current, kind: "draw-discard", tile: t };
  return n;
}

/** Taş at; okeyde attığı taşla eli bitirmek için finish=true. */
export function discard(st: OState, id: number, finish = false): OState {
  if (st.phase !== "play" || st.step !== "discard") throw new Error("notYourTurn");
  const n = clone(st);
  const p = n.players[n.current];
  const i = p.hand.findIndex((t) => t.id === id);
  if (i < 0) throw new Error("badTile");
  if (n.tookDiscard !== undefined && !p.opened) throw new Error("mustOpen");
  const [t] = p.hand.splice(i, 1);
  if (finish) {
    if (n.mode === "okey" && !canFinishOkey(p.hand, n.okey)) throw new Error("notFinished");
    if (n.mode === "101" && p.hand.length) throw new Error("notFinished");
  }
  p.discards.push(t);
  n.last = { seat: n.current, kind: "discard", tile: t };
  const done = (n.mode === "okey" && finish) || (n.mode === "101" && p.hand.length === 0 && p.opened);
  if (done) return { ...n, phase: "over", winner: n.current, reason: "finish", turns: n.turns + 1 };
  n.current = nextSeat(n.current);
  n.step = "draw";
  n.tookDiscard = undefined;
  n.turns++;
  if (!n.deck.length) return endByDeck(n);
  return n;
}

function endByDeck(n: OState): OState {
  if (n.mode === "okey") return { ...n, phase: "over", winner: null, reason: "deck" };
  const pen = n.players.map((p) => (p.opened ? handSum(p.hand, n.okey) : 202));
  const min = Math.min(...pen);
  return { ...n, phase: "over", winner: pen.indexOf(min) as Seat, reason: "deck", penalties: pen };
}

/** 101: el aç (perler en az 101 ya da 5 çift). Taşlar oyuncunun seçtiği gruplar. */
export function open(st: OState, groups: Tile[][], pairs = false): OState {
  if (st.mode !== "101" || st.phase !== "play" || st.step !== "discard") throw new Error("notYourTurn");
  const p0 = st.players[st.current];
  if (p0.opened) throw new Error("already");
  if (pairs) {
    if (groups.length < 5 || !groups.every((g) => g.length === 2 && isPair(g[0], g[1], st.okey))) throw new Error("needPairs");
  } else {
    const sum = groups.reduce((a, g) => a + meldPoints(g, st.okey), 0);
    if (groups.some((g) => !meldInfo(g, st.okey)) || sum < 101) throw new Error("need101");
  }
  const n = clone(st);
  const p = n.players[n.current];
  for (const g of groups) {
    for (const t of g) { const i = p.hand.findIndex((x) => x.id === t.id); if (i < 0) throw new Error("badTile"); p.hand.splice(i, 1); }
    n.melds.push({ tiles: g, kind: pairs ? "pair" : meldInfo(g, n.okey)!.kind, owner: n.current });
  }
  if (!p.hand.length) { // en az bir taş atmak için elde kalmalı
    throw new Error("keepOne");
  }
  p.opened = true;
  p.openedPairs = pairs;
  n.tookDiscard = undefined;
  n.last = { seat: n.current, kind: "open" };
  return n;
}

/** 101: açmış oyuncu yeni per koyar. */
export function layMeld(st: OState, g: Tile[]): OState {
  const p0 = st.players[st.current];
  if (st.mode !== "101" || !p0.opened || st.step !== "discard") throw new Error("notYourTurn");
  if (!meldInfo(g, st.okey)) throw new Error("badMeld");
  if (p0.hand.length - g.length < 1) throw new Error("keepOne");
  const n = clone(st);
  const p = n.players[n.current];
  for (const t of g) { const i = p.hand.findIndex((x) => x.id === t.id); if (i < 0) throw new Error("badTile"); p.hand.splice(i, 1); }
  n.melds.push({ tiles: g, kind: meldInfo(g, n.okey)!.kind, owner: n.current });
  n.last = { seat: n.current, kind: "lay" };
  return n;
}

/** 101: açmış oyuncu masadaki bir pere taş işler. */
export function layOn(st: OState, meldIndex: number, id: number): OState {
  const p0 = st.players[st.current];
  if (st.mode !== "101" || !p0.opened || st.step !== "discard") throw new Error("notYourTurn");
  if (p0.hand.length < 2) throw new Error("keepOne");
  const t = p0.hand.find((x) => x.id === id);
  const m = st.melds[meldIndex];
  if (!t || !m || m.kind === "pair") throw new Error("badTile");
  const nt = attach(m.tiles, t, st.okey);
  if (!nt) throw new Error("cantAttach");
  const n = clone(st);
  n.players[n.current].hand = n.players[n.current].hand.filter((x) => x.id !== id);
  n.melds[meldIndex] = { ...m, tiles: nt };
  n.last = { seat: n.current, kind: "lay" };
  return n;
}

/** 101 okey değiştirme (kullanıcının isteği, 26.12.2026): masadaki perde okey (ya da sahte okey yerine geçen gerçek okey)
 *  hangi taşın yerine geçiyorsa o taşı elinde tutan, açmış oyuncu taşını koyup okeyi eline alır. Per aynı kalır. */
export function swapTarget(meld: Tile[], t: Tile, okey: { c: number; n: number }): number {
  if (isWild(t, okey)) return -1;
  const info = meldInfo(meld, okey);
  if (!info) return -1;
  for (let i = 0; i < meld.length; i++) {
    if (!isWild(meld[i], okey)) continue;
    const nt = meld.slice(); nt[i] = t;
    const ni = meldInfo(nt, okey);
    if (ni && ni.kind === info.kind && ni.values.join(",") === info.values.join(",")) return i;
  }
  return -1;
}
export function swapOkey(st: OState, meldIndex: number, id: number): OState {
  const p0 = st.players[st.current];
  if (st.mode !== "101" || !p0.opened || st.step !== "discard") throw new Error("notYourTurn");
  const t = p0.hand.find((x) => x.id === id);
  const m = st.melds[meldIndex];
  if (!t || !m || m.kind === "pair") throw new Error("badTile");
  const wi = swapTarget(m.tiles, t, st.okey);
  if (wi < 0) throw new Error("cantAttach");
  const n = clone(st);
  const w = m.tiles[wi];
  const nt = m.tiles.slice(); nt[wi] = t;
  const hand = n.players[n.current].hand.filter((x) => x.id !== id);
  hand.push(w);
  n.players[n.current].hand = hand;
  n.melds[meldIndex] = { ...m, tiles: nt };
  n.last = { seat: n.current, kind: "lay" };
  return n;
}
/** Taşı belli bir pere bırakma (sürükle-bırak): önce okey değiştirme, olmazsa işleme. */
export function layOnto(st: OState, meldIndex: number, id: number): OState {
  const p0 = st.players[st.current];
  const t = p0.hand.find((x) => x.id === id);
  const m = st.melds[meldIndex];
  if (t && m && m.kind !== "pair" && swapTarget(m.tiles, t, st.okey) >= 0) return swapOkey(st, meldIndex, id);
  return layOn(st, meldIndex, id);
}

/** 101: elden yapılabilecek bütün işlemeler ve yeni perler (otomatik; oyuncunun "İşle" düğmesi ve bilgisayar). */
export function layAll(st: OState): OState {
  let n = st;
  for (let guard = 0; guard < 40; guard++) {
    const p = n.players[n.current];
    if (!p.opened || p.hand.length < 2) break;
    let changed = false;
    // Yeni perler (elde en az bir taş kalacak şekilde)
    const bm = bestMelds(p.hand, n.okey, 20000);
    for (const g of bm.melds) {
      if (n.players[n.current].hand.length - g.length >= 1) { try { n = layMeld(n, g); changed = true; } catch { /* olmadı */ } }
    }
    // Okey değiştirme: masadaki okeyin yerine geçtiği taş eldeyse koy, okeyi al
    for (const t of n.players[n.current].hand.filter((x) => !isWild(x, n.okey))) {
      const mi = n.melds.findIndex((m) => m.kind !== "pair" && swapTarget(m.tiles, t, n.okey) >= 0);
      if (mi >= 0) { n = swapOkey(n, mi, t.id); changed = true; }
    }
    // İşleme (okey taşını işlemek yerine elde tut)
    for (const t of n.players[n.current].hand.filter((x) => !isWild(x, n.okey))) {
      const mi = n.melds.findIndex((m) => m.kind !== "pair" && attach(m.tiles, t, n.okey));
      if (mi >= 0 && n.players[n.current].hand.length >= 2) { n = layOn(n, mi, t.id); changed = true; }
    }
    if (!changed) break;
  }
  if (n === st) throw new Error("nothingToLay");
  return n;
}

// ---------------- Bilgisayar ----------------

/** Taşın elde ne kadar işe yaradığı (perde, yarım perde, çift). */
function usefulness(t: Tile, hand: Tile[], okey: { c: number; n: number }): number {
  if (isWild(t, okey)) return 100;
  const x = real(t, okey);
  let u = 0;
  for (const o of hand) {
    if (o.id === t.id || isWild(o, okey)) continue;
    const y = real(o, okey);
    if (y.c === x.c && y.n === x.n) u += 2.5; // çift
    else if (y.c === x.c && Math.abs(y.n - x.n) === 1) u += 3;
    else if (y.c === x.c && Math.abs(y.n - x.n) === 2) u += 1.5;
    else if (y.c === x.c && ((x.n === 1 && y.n === 13) || (x.n === 13 && y.n === 1))) u += 2;
    else if (y.n === x.n && y.c !== x.c) u += 3;
  }
  return u;
}

/** Atılacak en az işe yarar taş. */
export function worstTile(hand: Tile[], st: OState): Tile {
  const okey = st.okey;
  let inMeld = new Set<number>();
  const bm = bestMelds(hand, okey, 15000);
  inMeld = new Set(bm.melds.flat().map((t) => t.id));
  let best = hand[0], bv = Infinity;
  for (const t of hand) {
    let v = usefulness(t, hand, okey) + (inMeld.has(t.id) ? 20 : 0);
    if (st.mode === "101") v += real(t, okey).n * 0.15; // büyük taşı önce at (ceza azalır)... ama açmak için büyükler değerli
    if (v < bv) { bv = v; best = t; }
  }
  return best;
}

/** Okey: eli bitiren atılacak taş varsa onu döndür. */
export function finishingTile(hand: Tile[], okey: { c: number; n: number }): Tile | null {
  if (hand.length !== 15) return null;
  for (const t of hand) if (!isWild(t, okey) && canFinishOkey(hand.filter((x) => x.id !== t.id), okey)) return t;
  for (const t of hand) if (canFinishOkey(hand.filter((x) => x.id !== t.id), okey)) return t;
  return null;
}

/** Bilgisayarın (ya da süresi dolan oyuncunun) bir adımı. */
export function botStep(st: OState): OState {
  if (st.phase !== "play") return st;
  const p = st.players[st.current];
  if (st.step === "draw") {
    const t = takeable(st);
    if (t && canTakeDiscard(st)) {
      const hand = [...p.hand, t];
      const gain = st.mode === "okey" ? (finishingTile(hand, st.okey) ? 100 : usefulness(t, p.hand, st.okey)) : usefulness(t, p.hand, st.okey) + (p.opened ? 0 : 50);
      if (isWild(t, st.okey) || gain >= 5.5) return drawDiscard(st);
    }
    return drawDeck(st);
  }
  if (st.mode === "okey") {
    const f = finishingTile(p.hand, st.okey);
    if (f) return discard(st, f.id, true);
    return discard(st, worstTile(p.hand, st).id);
  }
  // 101
  let n = st;
  if (!p.opened) {
    const bm = bestMelds(p.hand, st.okey);
    const pairs = pairsOf(p.hand, st.okey);
    if (bm.points >= 101 && p.hand.length - bm.melds.flat().length >= 1) n = open(n, bm.melds);
    else if (pairs.length >= 5 && pairs.length * 2 < p.hand.length) n = open(n, pairs.slice(0, Math.min(pairs.length, Math.floor((p.hand.length - 1) / 2))), true);
  }
  if (n.players[n.current].opened) { try { n = layAll(n); } catch { /* işlenecek taş yok */ } }
  const hand = n.players[n.current].hand;
  if (n.tookDiscard !== undefined && !n.players[n.current].opened) {
    // alınan taşla açılamadıysa (olmamalı): yine de at
  }
  const t = hand.length === 1 ? hand[0] : worstTile(hand, n);
  return discard(n, t.id, hand.length === 1);
}

/** Süre dolunca: oyuncunun turu bilgisayarca tamamlanır. */
export function autoTurn(st: OState): OState {
  let n = st;
  const s = st.current;
  for (let k = 0; k < 3 && n.phase === "play" && n.current === s; k++) n = botStep(n);
  return n;
}
