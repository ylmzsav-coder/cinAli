import { EXTRA_WORDS, LangCode, LangPack, TWO_LETTER_WORDS, VOWELS, gameLang } from "./lang";

export const MIN_WORD_LENGTH = 3;
/** Oynanabilen en kısa kelime: iki harfli kural (biri sesli, biri sessiz). */
export const MIN_PLAY_LENGTH = 2;
/**
 * Aynı harf per'i (okeydeki gibi): aynı harften 3 ya da 4 taş yan yana, her taş ayrı renkte
 * (3'lü per 3 ayrı renk, 4'lü per 4 ayrı renk: JJJJ). Joker eksik taşın yerine geçer.
 * Renk kontrolü taşlarla yapılır (engine.sameLetterProblem); sözlük yalnızca harf ve uzunluğa bakar.
 */
export const SAME_LETTER_MIN = 3;
export const SAME_LETTER_MAX = 4;
/** Bilgisayarın yere açabileceği aynı harf per'i uzunlukları. */
const SAME_LENGTHS = [3, 4];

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
  private readonly alphabetList: string[];

  constructor(list: Iterable<string>, pack: LangPack = gameLang()) {
    this.lang = pack.code;
    this.alphabetSet = new Set(pack.alphabet);
    this.alphabetList = pack.alphabet.filter((l) => l.length === 1);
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
    // Aynı harf per'leri (III, JJJ…) listenin başında: her seviyedeki bilgisayar bu kuralı bilir
    for (const len of SAME_LENGTHS) for (const l of this.alphabetList) {
      const idx = index[l.charCodeAt(0)];
      const counts = new Uint8Array(size);
      counts[idx] = len;
      out.push({ word: l.repeat(len), value: (idx + 1) * len, counts, len });
    }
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

  /** Listenin başındaki aynı harf per'i sayısı (bilgisayarın dağarcığına ayrıca eklenir). */
  get sameCount(): number {
    return SAME_LENGTHS.length * this.alphabetList.length;
  }

  /** Geçerli kelime mi: sözlükte olan (3+ harf), iki harfli kural ya da aynı harf per'i (III, JJJ…). */
  has(word: string): boolean {
    return this.words.has(word) || this.isTwoLetter(word) || this.isSameLetter(word);
  }

  /** Aynı harf per'i: aynı harften 3 ya da 4 taş yan yana (renkler ayrıca taşlarla denetlenir). */
  isSameLetter(word: string): boolean {
    const ch = [...word];
    return ch.length >= SAME_LETTER_MIN && ch.length <= SAME_LETTER_MAX && this.alphabetSet.has(ch[0]) && ch.every((c) => c === ch[0]);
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
