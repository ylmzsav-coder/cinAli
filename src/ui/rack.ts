/**
 * Okey ıstakası: 2 sıra × 13 yuva (kullanıcının isteğiyle 16'dan 13'e: taşlar daha büyük). Taşlar yuvalara istenildiği gibi yerleşir;
 * aynı sırada yan yana duran taşlar bir grup (kelime adayı) oluşturur, boş
 * yuvalar grupları ayırır. Saf fonksiyonlar (test edilebilir).
 */
export const RACK_COLS = 13;
export const RACK_ROWS = 2;
export const RACK_SLOTS = RACK_COLS * RACK_ROWS;

/** Yuva dizisi: her yuvada taş kimliği ya da null. */
export type Slots = (number | null)[];

export const emptySlots = (): Slots => Array(RACK_SLOTS).fill(null);

/** Yeni elin taşlarını yerleştirir: üst sıradan başlayarak soldan sağa. */
export function initialSlots(ids: number[]): Slots {
  const s = emptySlots();
  ids.slice(0, RACK_SLOTS).forEach((id, i) => (s[i] = id));
  return s;
}

/**
 * Istakayı oyun durumuyla eşitler: artık elde olmayan taşları kaldırır, yeni
 * gelen taşları yerleştirir. Yeni taş tercihen `preferred` yuvaya (sürükleyip
 * bırakılan), yoksa alt sıranın en sağındaki boş yuvaya (okeydeki gibi) konur.
 */
export function syncSlots(slots: Slots, rackIds: number[], preferred: number | null = null): Slots {
  const have = new Set(rackIds);
  const next = slots.map((id) => (id !== null && have.has(id) ? id : null));
  const placed = new Set(next.filter((x): x is number => x !== null));
  for (const id of rackIds) {
    if (placed.has(id)) continue;
    let at = preferred !== null && preferred >= 0 && preferred < RACK_SLOTS && next[preferred] === null ? preferred : -1;
    preferred = null;
    if (at < 0) {
      for (let i = RACK_SLOTS - 1; i >= 0; i--) {
        if (next[i] === null) {
          at = i;
          break;
        }
      }
    }
    if (at < 0) break; // yer yok (olmamalı: 26 yuva > elde en fazla 21 taş)
    next[at] = id;
    placed.add(id);
  }
  return next;
}

/** Taşı yuvaya taşır; yuva doluysa iki taş yer değiştirir. */
export function moveTile(slots: Slots, id: number, to: number): Slots {
  const from = slots.indexOf(id);
  if (from < 0 || to < 0 || to >= RACK_SLOTS || from === to) return slots;
  const next = slots.slice();
  next[from] = next[to];
  next[to] = id;
  return next;
}

/**
 * Birden çok taşı (seçili per) hedef yuvadan başlayarak yan yana taşır.
 * Hedef aralık aynı sırada ve (taşınan taşlar dışında) boş değilse null döner.
 */
export function moveGroup(slots: Slots, ids: number[], to: number): Slots | null {
  const n = ids.length;
  const row = Math.floor(to / RACK_COLS);
  if (to < 0 || (to % RACK_COLS) + n > RACK_COLS || row >= RACK_ROWS) return null;
  const next = slots.map((id) => (id !== null && ids.includes(id) ? null : id));
  for (let k = 0; k < n; k++) if (next[to + k] !== null) return null;
  ids.forEach((id, k) => (next[to + k] = id));
  return next;
}

export interface RackGroup {
  /** Gruptaki taşların yuva numaraları (soldan sağa). */
  slots: number[];
  ids: number[];
}

/** Aynı sırada yan yana duran taş grupları (soldan sağa, üst sıra önce). */
export function groupsOf(slots: Slots): RackGroup[] {
  const out: RackGroup[] = [];
  for (let r = 0; r < RACK_ROWS; r++) {
    let cur: RackGroup | null = null;
    for (let c = 0; c < RACK_COLS; c++) {
      const i = r * RACK_COLS + c;
      const id = slots[i];
      if (id === null) {
        cur = null;
        continue;
      }
      if (!cur) {
        cur = { slots: [], ids: [] };
        out.push(cur);
      }
      cur.slots.push(i);
      cur.ids.push(id);
    }
  }
  return out;
}

/** Taşları verilen sırayla, aralarında boşluk bırakmadan baştan dizer (Harfe/Renge Diz). */
export function packSlots(ids: number[]): Slots {
  return initialSlots(ids);
}

/**
 * Kelimeleri ıstakaya dizer: her kelime ayrı grup, aralarında boşluk
 * (sığarsa 2 yuva, sığmazsa 1); kelime bir sıraya sığmazsa alt sıraya geçer.
 * Kelimeye girmeyen taşlar alt sıranın sağ ucuna, ayrı dizilir.
 */
export function arrangeWords(words: number[][], rest: number[]): Slots {
  const s = emptySlots();
  for (const gap of [2, 1]) {
    s.fill(null);
    let row = 0;
    let col = 0;
    let ok = true;
    for (const w of words) {
      if (col > 0 && col + gap + w.length > RACK_COLS) {
        row++;
        col = 0;
      }
      if (col > 0) col += gap;
      if (row >= RACK_ROWS || col + w.length > RACK_COLS) {
        ok = false;
        break;
      }
      w.forEach((id, k) => (s[row * RACK_COLS + col + k] = id));
      col += w.length;
    }
    if (!ok) continue;
    // Kalan taşlar: alt sıranın sağından sola, kelimelerden en az bir yuva uzakta
    let i = RACK_SLOTS - 1;
    for (const id of rest.slice().reverse()) {
      while (i >= 0 && (s[i] !== null || (i > 0 && s[i - 1] !== null && !rest.includes(s[i - 1]!)))) i--;
      if (i < 0) {
        ok = false;
        break;
      }
      s[i--] = id;
    }
    if (ok) return s;
  }
  // Çok sıkışık: kelimeler peş peşe (bir boşlukla) yerleşemediyse sırayla diz
  return initialSlots([...words.flat(), ...rest]);
}
