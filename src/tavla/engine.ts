/**
 * Tavla (iki kişilik, 15'er pul, iki zar). Kurallar: klasik tavla (uluslararası backgammon ile aynı dizilim).
 *
 * Hane numaraları 0–23. Oyuncu 0 (beyaz, biz) 23'ten 0'a doğru ilerler ve 0–5 arası evinden pul toplar;
 * oyuncu 1 (siyah) 0'dan 23'e ilerler, evi 18–23'tür. points[i] > 0: oyuncu 0'ın pulları, < 0: oyuncu 1'in.
 * - Kırılan pul (tek pulun üstüne gelinir) kırık pullar arasına (bar) gider; bar'da pul varken önce o girilir.
 * - Çift zar (6-6 gibi) dört kez oynanır.
 * - Oynanabilen en çok zar oynanmalıdır; yalnızca biri oynanabiliyorsa büyük zar oynanır.
 * - Bütün pullar evdeyken toplanır: zar tam haneyi gösterirse o haneden; daha büyükse ve yukarıda pul yoksa
 *   en yüksek haneden toplanır.
 * - 15 pulunu ilk toplayan kazanır; rakip hiç pul toplayamamışsa "mars" olur (çip ödülü aynıdır).
 */
export const VERSION = 1;

export type Seat = 0 | 1;
export const BAR = -1; // kaynak olarak kırık pullar
export const OFF = 24; // hedef olarak toplama

export interface Step { from: number; to: number; die: number; hit: boolean }

export interface TState {
  v: number;
  seed: number;
  names: [string, string];
  bots: [boolean, boolean];
  points: number[];
  bar: [number, number];
  off: [number, number];
  current: Seat;
  phase: "roll" | "move" | "over";
  /** Atılan zarlar (gösterim) */
  rolled: number[];
  /** Kalan zarlar */
  dice: number[];
  /** Bu turda oynanan hamleler (geri alma ve son hamlenin gösterimi) */
  moved: Step[];
  /** Turun başındaki durum (geri al) */
  undo?: { points: number[]; bar: [number, number]; off: [number, number]; dice: number[] };
  /** Rakibin son turdaki hamleleri */
  last: Step[];
  lastSeat: Seat | null;
  turns: number;
  winner: Seat | null;
  mars: boolean;
  /** Zar atıldı ama oynanacak hamle yok */
  blocked?: boolean;
  /** Açılış zarları: başlayan oyuncu ilk "Zar at"ta bu iki zarı atar */
  opening?: [number, number];
}

/** Tekrarlanabilir zar (seed'li). */
function rng(seed: number) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const die = (st: TState) => 1 + Math.floor(rng(st.seed * 7919 + st.turns * 131 + 17)() * 6);
const die2 = (st: TState) => { const r = rng(st.seed * 7919 + st.turns * 131 + 17); r(); return 1 + Math.floor(r() * 6); };

export function startPoints(): number[] {
  const p = Array(24).fill(0);
  p[23] = 2; p[12] = 5; p[7] = 3; p[5] = 5;
  p[0] = -2; p[11] = -5; p[16] = -3; p[18] = -5;
  return p;
}

export function newTavla(names: [string, string], bots: [boolean, boolean], seed: number): TState {
  const st: TState = {
    v: VERSION, seed, names, bots, points: startPoints(), bar: [0, 0], off: [0, 0], current: 0, phase: "move",
    rolled: [], dice: [], moved: [], last: [], lastSeat: null, turns: 0, winner: null, mars: false,
  };
  // Açılış: iki zar farklı gelene kadar atılır; büyük zarı atan bu iki zarla başlar
  let a = 0, b = 0, k = 0;
  do { const r = rng(seed * 31 + k++ * 977 + 5); a = 1 + Math.floor(r() * 6); b = 1 + Math.floor(r() * 6); } while (a === b);
  st.current = a > b ? 0 : 1;
  // Başlayan oyuncu zarı kendisi atar (kullanıcının isteği): oyun "roll" aşamasında başlar
  st.phase = "roll";
  st.opening = [a, b];
  return st;
}

const snap = (st: TState) => ({ points: st.points.slice(), bar: [st.bar[0], st.bar[1]] as [number, number], off: [st.off[0], st.off[1]] as [number, number], dice: st.dice.slice() });
const sign = (s: Seat) => (s === 0 ? 1 : -1);
const own = (st: TState, s: Seat, i: number) => st.points[i] * sign(s);
const isHome = (s: Seat, i: number) => (s === 0 ? i <= 5 : i >= 18);
const allHome = (st: TState, s: Seat) => st.bar[s] === 0 && st.points.every((v, i) => !(v * sign(s) > 0) || isHome(s, i));

/** Tek zarla yapılabilen hamleler (en çok zar kuralı uygulanmadan). */
function rawSteps(st: TState, d: number): Step[] {
  const s = st.current;
  const out: Step[] = [];
  const land = (to: number) => own(st, s, to) >= -1; // rakibin 2+ pulu yoksa konulur
  if (st.bar[s] > 0) {
    const to = s === 0 ? 24 - d : d - 1;
    if (land(to)) out.push({ from: BAR, to, die: d, hit: own(st, s, to) === -1 });
    return out;
  }
  const home = allHome(st, s);
  for (let i = 0; i < 24; i++) {
    if (own(st, s, i) <= 0) continue;
    const to = s === 0 ? i - d : i + d;
    if (to >= 0 && to <= 23) {
      if (land(to)) out.push({ from: i, to, die: d, hit: own(st, s, to) === -1 });
    } else if (home) {
      const dist = s === 0 ? i + 1 : 24 - i; // haneden çıkışa uzaklık
      if (dist === d) out.push({ from: i, to: OFF, die: d, hit: false });
      else if (d > dist) {
        // daha geride (evin yukarısında) pul yoksa büyük zarla toplanır
        const behind = s === 0 ? st.points.slice(i + 1, 6).some((v) => v > 0) : st.points.slice(18, i).some((v) => v < 0);
        if (!behind) out.push({ from: i, to: OFF, die: d, hit: false });
      }
    }
  }
  return out;
}

/** Hamleyi uygular (doğruluk denetimi yapmaz). */
export function apply(st: TState, m: Step): TState {
  const s = st.current;
  const n: TState = { ...st, points: st.points.slice(), bar: [st.bar[0], st.bar[1]], off: [st.off[0], st.off[1]], dice: st.dice.slice(), moved: [...st.moved, m] };
  if (m.from === BAR) n.bar[s]--; else n.points[m.from] -= sign(s);
  if (m.to === OFF) n.off[s]++;
  else {
    if (m.hit) { n.points[m.to] = 0; n.bar[(1 - s) as Seat]++; }
    n.points[m.to] += sign(s);
  }
  n.dice.splice(n.dice.indexOf(m.die), 1);
  return n;
}

/** En uzun hamle dizisinin uzunluğu (en çok 4); aynı pozisyonlar bir kez hesaplanır. */
function maxDepth(st: TState, memo = new Map<string, number>()): number {
  if (!st.dice.length || st.off[st.current] === 15) return 0;
  const k = st.points.join(",") + "|" + st.bar.join(",") + "|" + st.off.join(",") + "|" + st.dice.join(",");
  const m0 = memo.get(k);
  if (m0 !== undefined) return m0;
  let best = 0;
  outer: for (const d of new Set(st.dice)) {
    for (const m of rawSteps(st, d)) {
      best = Math.max(best, 1 + maxDepth(apply(st, m), memo));
      if (best === st.dice.length) break outer;
    }
  }
  memo.set(k, best);
  return best;
}

/** Kurallara uygun tek adımlar: oynanabilecek en çok zarı oynatan dizilerin ilk adımları. */
export function legalSteps(st: TState): Step[] {
  if (st.phase === "over" || !st.dice.length) return [];
  const memo = new Map<string, number>();
  const want = maxDepth(st, memo);
  if (want === 0) return [];
  let out: Step[] = [];
  for (const d of new Set(st.dice)) for (const m of rawSteps(st, d)) if (1 + maxDepth(apply(st, m), memo) === want) out.push(m);
  // Yalnızca bir zar oynanabiliyorsa büyük olan oynanır
  if (want === 1 && st.dice.length === 2 && st.dice[0] !== st.dice[1]) {
    const big = Math.max(...st.dice);
    if (out.some((m) => m.die === big)) out = out.filter((m) => m.die === big);
  }
  return out;
}

/** Zar at (sıra bizdeyken, "roll" aşamasında). */
export function roll(st: TState): TState {
  if (st.phase !== "roll") throw new Error("notYourTurn");
  const [a, b] = st.turns === 0 && st.opening ? st.opening : [die(st), die2(st)];
  const dice = a === b ? [a, a, a, a] : [a, b];
  const n: TState = { ...st, phase: "move", rolled: [a, b], dice, moved: [] };
  n.undo = snap(n);
  n.blocked = legalSteps(n).length === 0;
  return n;
}

/** Tek pul oynat. */
export function move(st: TState, from: number, to: number): TState {
  if (st.phase !== "move") throw new Error("notYourTurn");
  const opts = legalSteps(st).filter((m) => m.from === from && m.to === to);
  if (!opts.length) throw new Error("badMove");
  // Aynı hedefe iki zarla gidilebiliyorsa (toplamada) küçük zar kullanılır
  const m = opts.reduce((a, b) => (b.die < a.die ? b : a));
  let n = apply(st, m);
  if (n.off[st.current] === 15) {
    const loser = (1 - st.current) as Seat;
    n = { ...n, phase: "over", winner: st.current, mars: n.off[loser] === 0, dice: [], last: n.moved, lastSeat: st.current, turns: st.turns + 1 };
  }
  return n;
}

/**
 * Bir pulun bu turda gidebileceği bütün haneler (tek zarla ya da zarların toplamıyla) ve oraya giden adımlar.
 * 4-3'te aynı pul tek seferde 7 hane gidebilir; her ara adım kurala uygun olmalıdır (ara hane kapalıysa o yol sayılmaz).
 * Aynı haneye iki yoldan gidilebiliyorsa az adımlı olan, eşitse yolda pul kıran seçilir.
 */
export function reach(st: TState, from: number): Map<number, Step[]> {
  const out = new Map<number, Step[]>();
  const hits = (p: Step[]) => p.filter((m) => m.hit).length;
  let level: { st: TState; at: number; path: Step[] }[] = [{ st, at: from, path: [] }];
  while (level.length) {
    const next: typeof level = [];
    for (const x of level) {
      if (x.at === OFF || x.st.phase !== "move") continue;
      for (const to of new Set(legalSteps(x.st).filter((m) => m.from === x.at).map((m) => m.to))) {
        const n = move(x.st, x.at, to), path = [...x.path, n.moved[n.moved.length - 1]], old = out.get(to);
        if (!old || (old.length === path.length && hits(path) > hits(old))) out.set(to, path);
        next.push({ st: n, at: to, path });
      }
    }
    level = next;
  }
  return out;
}

/** Pulu hedefe götürür: gerekirse birden çok zarı art arda oynar. */
export function moveTo(st: TState, from: number, to: number): TState {
  if (st.phase !== "move") throw new Error("notYourTurn");
  const path = reach(st, from).get(to);
  if (!path) throw new Error("badMove");
  return path.reduce((n, m) => move(n, m.from, m.to), st);
}

/** Turu bitir: kalan zar oynanamıyorsa sıra rakibe geçer. */
export function endTurn(st: TState): TState {
  if (st.phase !== "move") return st;
  if (legalSteps(st).length) throw new Error("mustMove");
  return { ...st, current: (1 - st.current) as Seat, phase: "roll", dice: [], rolled: st.rolled, last: st.moved, lastSeat: st.current, moved: [], undo: undefined, turns: st.turns + 1, blocked: false };
}

/** Bu turdaki hamleleri geri al. */
export function undoTurn(st: TState): TState {
  if (st.phase !== "move" || !st.undo || !st.moved.length) return st;
  const u = st.undo;
  return { ...st, points: u.points.slice(), bar: [u.bar[0], u.bar[1]], off: [u.off[0], u.off[1]], dice: u.dice.slice(), moved: [] };
}

/** Turun hamle bitti mi (zar kalmadı ya da oynanamıyor). */
export const turnDone = (st: TState) => st.phase === "move" && legalSteps(st).length === 0;

/** Pip sayısı: oyuncunun bütün pullarını toplamak için gereken toplam zar. */
export function pips(st: TState, s: Seat): number {
  let n = st.bar[s] * 25;
  st.points.forEach((v, i) => { if (v * sign(s) > 0) n += v * sign(s) * (s === 0 ? i + 1 : 24 - i); });
  return n;
}

// ---------------- Bilgisayar ----------------

/** Pozisyon değerlendirmesi (s oyuncusu açısından; büyük daha iyi). */
function evaluate(st: TState, s: Seat): number {
  const o = (1 - s) as Seat;
  let v = (pips(st, o) - pips(st, s)) * 1.0;
  v += st.off[s] * 6 - st.off[o] * 6;
  v += st.bar[o] * 14 - st.bar[s] * 14;
  // Rakibin bu hanelere ulaşma ihtimali: açık pul (blot) cezası, rakibe yakınsa daha büyük
  const oppPos: number[] = [];
  st.points.forEach((x, i) => { if (x * sign(o) > 0) oppPos.push(i); });
  if (st.bar[o]) oppPos.push(o === 0 ? 24 : -1);
  for (let i = 0; i < 24; i++) {
    const c = st.points[i] * sign(s);
    if (c === 1) {
      // rakip bu pula geriden gelerek vurabilir mi (1–12 hane uzaklıkta)
      const hitters = oppPos.filter((p) => { const d = o === 0 ? p - i : i - p; return d > 0 && d <= 12; }).length;
      if (hitters) v -= 5 + (isHome(o, i) ? 0 : 3) + Math.min(hitters, 3) * 1.5;
    } else if (c >= 2) {
      v += isHome(s, i) ? 4 : 2; // kapı (dolu hane)
      if (c > 4) v -= (c - 4) * 0.8; // aşırı yığılma
    }
  }
  // Ardışık kapılar (rakibi bloke eder)
  let run = 0;
  for (let k = 0; k < 24; k++) {
    const i = s === 0 ? k : 23 - k;
    if (st.points[i] * sign(s) >= 2) { run++; if (run >= 3) v += run; } else run = 0;
  }
  if (st.off[s] === 15) v += 1000;
  return v;
}

/** Bu turun en iyi hamle dizisi: bütün olası diziler bir kez çıkarılır (aynı pozisyonlar elenir). */
export function bestSequence(st: TState): Step[] {
  const s = st.current;
  const ends: { seq: Step[]; st: TState }[] = [];
  const visited = new Set<string>();
  const key = (x: TState) => x.points.join(",") + "|" + x.bar.join(",") + "|" + x.off.join(",") + "|" + x.dice.join(",");
  const walk = (cur: TState, seq: Step[]) => {
    const k = key(cur);
    if (visited.has(k)) return;
    visited.add(k);
    let any = false;
    if (cur.off[s] < 15) {
      for (const d of new Set(cur.dice)) for (const m of rawSteps(cur, d)) { any = true; walk(apply(cur, m), [...seq, m]); }
    }
    if (!any) ends.push({ seq, st: cur });
  };
  walk(st, []);
  const want = Math.max(0, ...ends.map((e) => e.seq.length));
  let pool = ends.filter((e) => e.seq.length === want);
  if (want === 1 && st.dice.length === 2 && st.dice[0] !== st.dice[1]) {
    const big = Math.max(...st.dice);
    if (pool.some((e) => e.seq[0].die === big)) pool = pool.filter((e) => e.seq[0].die === big);
  }
  let best: Step[] = [];
  let bestV = -Infinity;
  for (const e of pool) { const v = evaluate(e.st, s); if (v > bestV) { bestV = v; best = e.seq; } }
  return best;
}

/** Bilgisayarın (ya da süresi dolan oyuncunun) bir adımı: zar at, pul oynat ya da turu bitir. */
export function botStep(st: TState): TState {
  if (st.phase === "over") return st;
  if (st.phase === "roll") return roll(st);
  const seq = bestSequence(st);
  if (!seq.length) return endTurn(st);
  return move(st, seq[0].from, seq[0].to);
}

/** Süre dolunca: oyuncunun turu bilgisayarca tamamlanır. */
export function autoFinishTurn(st: TState): TState {
  let n = st;
  const s = st.current;
  for (let k = 0; k < 8 && n.phase !== "over" && n.current === s; k++) n = botStep(n);
  return n;
}
