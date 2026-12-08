import { EXTRA_WORDS, LangCode, LangPack, TWO_LETTER_WORDS, VOWELS, gameLang } from "./lang";

export const MIN_WORD_LENGTH = 3;
/** Oynanabilen en kısa kelime: iki harfli kural (biri sesli, biri sessiz). */
export const MIN_PLAY_LENGTH = 2;

export interface DictWord {
  word: string;
  value: number;
  /** Her harften kaç adet (alfabe sırasıyla). */
  counts: Uint8Array;
  len: number;
}

/** Bir dilin sözlüğü (varsayılan: etkin oyun dili). */
export class Dictionary {
  readonly lang: LangCode;
  readonly words: Set<string>;
  private readonly alphabetSet: Set<string>;
  private readonly index: Int16Array;
  private readonly size: number;
  private entryCache: DictWord[] | null = null;

  constructor(list: Iterable<string>, pack: LangPack = gameLang()) {
    this.lang = pack.code;
    this.alphabetSet = new Set(pack.alphabet);
    this.size = pack.alphabet.length;
    // Harf → sıra tablosu (UTF-16 koduyla doğrudan erişim; Map'ten çok daha hızlı)
    const index = (this.index = new Int16Array(65536).fill(-1));
    pack.alphabet.forEach((l, i) => { if (l.length === 1) index[l.charCodeAt(0)] = i; });
    this.words = new Set();
    // Dilin ek kelimeleri (Türkçe: en sık 3 harfli Kürtçe kelimeler) sözlüğün sonuna eklenir
    const extra = EXTRA_WORDS[pack.code] ?? [];
    const all = extra.length ? [...list, ...extra] : list;
    outer: for (const raw of all) {
      const w = raw.trim();
      if (w.length < MIN_WORD_LENGTH || this.words.has(w)) continue;
      for (let k = 0; k < w.length; k++) if (index[w.charCodeAt(k)] < 0) continue outer;
      this.words.add(w);
    }
  }

  /**
   * Bilgisayar oyuncularının kullandığı kelime listesi (harf sayılarıyla). Açılışı
   * yavaşlatmasın diye ilk gerektiğinde bir kez hesaplanır.
   */
  get entries(): DictWord[] {
    if (this.entryCache) return this.entryCache;
    const { index, size } = this;
    const out: DictWord[] = [];
    for (const w of this.words) {
      const counts = new Uint8Array(size);
      let value = 0;
      for (let k = 0; k < w.length; k++) {
        const idx = index[w.charCodeAt(k)];
        counts[idx]++;
        value += idx + 1;
      }
      out.push({ word: w, value, counts, len: w.length });
    }
    return (this.entryCache = out);
  }

  /** Geçerli kelime mi: sözlükte olan (3+ harf) ya da iki harfli kural. */
  has(word: string): boolean {
    return this.words.has(word) || this.isTwoLetter(word);
  }

  /**
   * İki harfli kelimeler: dilin listesi varsa yalnızca listedekiler (Türkçe: AK,
   * EL, ON, İŞ…); yoksa biri sesli, biri sessiz harf olan her ikili. Oyuncu elinde
   * son taşlarla kalınca bitirebilsin diye.
   */
  isTwoLetter(word: string): boolean {
    const ch = [...word];
    if (ch.length !== 2 || !ch.every((c) => this.alphabetSet.has(c))) return false;
    const list = TWO_LETTER_WORDS[this.lang];
    if (list) return list.includes(word);
    const v = VOWELS[this.lang];
    return v.includes(ch[0]) !== v.includes(ch[1]);
  }

  static fromText(text: string, pack?: LangPack): Dictionary {
    return new Dictionary(text.split("\n"), pack);
  }
}
