/**
 * Oyun dilleri: alfabe (harf değeri = alfabedeki sıra), taş dağılımı ve
 * sözlük dosyası. Taş dağılımları her dilde toplam 104 harf taşıdır (+2 joker = 106 taş, okeydeki gibi) ve harf
 * sıklığından türetilip bot simülasyonuyla dengelenmiştir.  Türkçede A ve E 4'er
 * adettir; sesli harf taşı toplamı alfabedeki harf sayısı kadardır (29); O 6 adettir.
 */

export type LangCode = "tr" | "en" | "de" | "fr" | "es" | "it" | "pt";

export interface LangPack {
  code: LangCode;
  /** Dilin kendi adıyla. */
  name: string;
  /** BCP 47 yerel ayarı (büyük harf dönüşümü ve sayı biçimi için). */
  locale: string;
  alphabet: string[];
  counts: Record<string, number>;
  /** Kelime oyunu bu dilde oynanabilir mi (sözlük hazır mı). */
  playable: boolean;
}

const split = (s: string) => [...s];

/**
 * İki harfli geçerli kelimeler: her dilde yalnızca listedekiler geçerlidir
 * (Türkçe: oyun sahibinin belirlediği liste; diğer diller: o dilin anlamlı iki
 * harfli kelimeleri, aksanlar oyun alfabesine göre sadeleştirilmiş). Liste
 * olmayan bir dilde biri sesli biri sessiz harf olan her ikili geçerlidir.
 */
/**
 * Türkçe ekrana ek kelimeler: en çok kullanılan 3 harfli Kürtçe (Kurmancî) kelimeler, bütün masalarda
 * geçerli. Yalnızca oyunun taşlarında olan harflerle yazılanlar (ê, î, û, q, w, x içerenler yok).
 * Kürtçe i (noktalı) oyunda İ taşıyla yazılır. Türkçede zaten olanlar (MAL, SAL, DİL…) tekrar eklenmez.
 */
export const KURMANJI_WORDS: readonly string[] = [
  "NAN", // ekmek
  "BAV", // baba
  "MAL", // ev
  "KUR", // oğul
  "KEÇ", // kız
  "JİN", // kadın, hayat
  "ROJ", // gün, güneş
  "ŞEV", // gece
  "SAL", // yıl
  "MEH", // ay
  "DEV", // ağız
  "SER", // baş
  "DİL", // yürek
  "ÇAV", // göz
  "DAR", // ağaç
  "GUL", // gül
  "MAR", // yılan
  "PEZ", // koyun
  "SAR", // soğuk
  "SOR", // kırmızı
  "REŞ", // siyah
  "ZER", // sarı, altın
  "NAV", // ad, iç
  "KAR", // iş
  "BAŞ", // iyi
  "ZOR", // çok
  "JAN", // ağrı
  "ŞER", // kavga, savaş
  "PAŞ", // sonra
  "ÇEP", // sol
  "BES", // yeter
  "DEM", // zaman
  "KAL", // yaşlı adam
  "PİR", // çok, yaşlı
  "BAR", // yük
  "TAV", // sıcaklık
  "ZİK", // karın
  "GOR", // mezar
  "HEV", // birbiri
];
/**
 * Türkçe ekrana ek kelimeler: en sık kullanılan 3 harfli İngilizce kelimeler, bütün masalarda geçerli.
 * Türkçe taşlarda Q, W, X olmadığı için bu harfleri içerenler yok (BOX, TWO, WEB…). İngilizcedeki "i"
 * İngilizcede yazıldığı gibi noktasız I taşıyla yazılır (BIG, ICE, OIL).
 */
export const ENGLISH_WORDS: readonly string[] = [
  "AND", "YES", "BIG", "CAT", "DOG", "SUN", "CAR", "BUS", "BOY", "MAN", "RED", "HOT",
  "TOP", "FUN", "JOB", "MAP", "PEN", "CUP", "BED", "EGG", "TEA", "SEA", "ICE", "KEY",
  "SKY", "DAY", "BAD", "YOU", "ONE", "TEN", "OLD", "AGE", "AIR", "ART", "ARM", "LEG",
  "EYE", "EAR", "HAT", "BAG", "FAN", "GAS", "GYM", "HIT", "NET", "OIL", "PET", "RUN",
  "SAD", "TOY", "VAN", "ZOO", "ZIP", "GET", "SET", "PUT", "CUT", "BUY", "PAY", "SAY",
  "SEE", "TRY", "USE", "FLY", "SIT",
];
/** Dile göre sözlüğe eklenen kelimeler (yalnızca Türkçe: Kürtçe ve İngilizce kelimeler). */
export const EXTRA_WORDS: Partial<Record<LangCode, readonly string[]>> = { tr: [...KURMANJI_WORDS, ...ENGLISH_WORDS] };

export const TWO_LETTER_WORDS: Partial<Record<LangCode, readonly string[]>> = {
  // Yalnızca Türkçede anlamı olan iki harfli kelimeler (TDK): isimler, fiil kökleri, zamirler, ünlemler.
  // Harf adları (RA, TA, PE…), ekler/ilgeçler (Mİ, DE, Kİ) ve eski/az bilinen sözler (ÜT, AB, OD, IR…) yok.
  tr: [
    "AD", "AF", "AH", "AK", "AL", "AN", "AR", "AS", "AT", "AV", "AY", "AZ", "AÇ", "AĞ", "AŞ",
    "EK", "EL", "EN", "ER", "ES", "ET", "EV", "EY", "EZ", "EŞ",
    "İÇ", "İL", "İN", "İP", "İS", "İT", "İZ", "İŞ",
    "OF", "OH", "OK", "OL", "ON", "OT", "OY",
    "ÖÇ", "ÖD", "ÖF", "ÖL", "ÖN", "ÖP", "ÖR", "ÖT", "ÖZ",
    "UÇ", "UN", "UR", "US", "UT", "UY", "UZ",
    "ÜÇ", "ÜN", "ÜS",
    "BU", "ŞU", "NE", "SU", "YE", "YA", "VE", "HA",
  ],
  en: ["AD", "AH", "AM", "AN", "AS", "AT", "AW", "AX", "AY", "BE", "BY", "DO", "GO", "HA", "HE", "HI", "IF", "IN", "IS", "IT", "ME", "MY", "NO", "OF", "OH", "OK", "ON", "OR", "OW", "OX", "PA", "PI", "SO", "TO", "UP", "US", "WE", "YE", "YO"],
  de: ["AB", "AH", "AN", "AU", "DA", "DU", "EI", "ER", "ES", "IM", "IN", "JA", "JE", "NA", "OB", "OH", "SO", "UM", "WO", "ZU", "ÖL"],
  fr: ["AH", "AI", "AN", "AU", "BU", "CA", "CE", "CI", "DE", "DO", "DU", "EH", "EN", "ES", "ET", "EU", "FA", "HA", "HE", "IL", "IN", "JE", "LA", "LE", "LI", "LU", "MA", "ME", "MI", "MU", "NE", "NI", "NU", "OH", "ON", "OR", "OS", "OU", "PU", "RE", "RU", "SA", "SE", "SI", "SU", "TA", "TE", "TU", "UN", "VA", "VU"],
  es: ["AH", "AL", "AY", "DA", "DE", "DI", "DO", "EH", "EL", "EN", "ES", "FA", "HA", "HE", "IR", "JA", "LA", "LE", "LO", "ME", "MI", "NI", "NO", "OH", "OS", "SE", "SI", "SU", "TE", "TI", "TU", "UN", "VA", "VE", "VI", "YA", "YO"],
  it: ["AH", "AI", "AL", "CE", "CI", "DA", "DI", "DO", "EH", "FA", "FU", "HA", "HO", "IL", "IN", "LA", "LE", "LI", "LO", "MA", "ME", "MI", "NE", "NO", "OH", "RE", "SE", "SI", "SO", "SU", "TE", "TI", "TU", "UN", "VA", "VI"],
  pt: ["AH", "AI", "AO", "AS", "DA", "DE", "DO", "EH", "EI", "EM", "ES", "EU", "HA", "JA", "LA", "LE", "ME", "NA", "NO", "NU", "OH", "OI", "OS", "OU", "PE", "PO", "SE", "SI", "SO", "TE", "TU", "UM", "VA", "VE", "VI", "VO", "XI"],
};

/** Her dilin sesli harfleri (iki harfli kelime kuralı için). */
export const VOWELS: Record<LangCode, string> = {
  tr: "AEIİOÖUÜ",
  en: "AEIOU",
  de: "AEIOUÄÖÜ",
  fr: "AEIOU",
  es: "AEIOU",
  it: "AEIOU",
  pt: "AEIOU",
};

function counts(alphabet: string, list: number[]): Record<string, number> {
  const a = split(alphabet);
  if (a.length !== list.length) throw new Error("taş dağılımı alfabeyle uyuşmuyor");
  return Object.fromEntries(a.map((l, i) => [l, list[i]]));
}

const LATIN = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/*
 * Taş dağılımları (Türkçe dışındaki diller): sözlüğün en sık 4.000 kelimesindeki harf sıklığına göre
 * ayarlandı ve bilgisayar oyunlarıyla Türkçe ölçüye getirildi (ilk elde açabilme ~%95, 4 kişilik
 * masada oyun ~7,5 tur). Portekizce zaten bu ölçüdeydi, değiştirilmedi. İspanyolcada A ve E 7 (8 ile 2 kişilik masa uzuyordu).
 */
export const LANGS: Record<LangCode, LangPack> = {
  tr: {
    code: "tr", name: "Türkçe", locale: "tr-TR", playable: true,
    alphabet: split("ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ"),
    //               A B C Ç D E F G Ğ H I İ J K L M N O Ö P R S Ş T U Ü V Y Z
    counts: counts("ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ", [7, 4, 2, 2, 5, 5, 1, 2, 1, 2, 4, 6, 1, 8, 6, 5, 5, 3, 1, 2, 6, 5, 2, 6, 3, 2, 2, 4, 2]),
  },
  en: {
    code: "en", name: "English", locale: "en-US", playable: true,
    alphabet: split(LATIN),
    //               A B C D E F G H I J K L M N O P Q R S T U V W X Y Z
    counts: counts(LATIN, [6, 4, 5, 4, 6, 3, 4, 4, 5, 2, 3, 5, 4, 5, 5, 4, 2, 5, 5, 5, 4, 3, 3, 2, 4, 2]),
  },
  fr: {
    code: "fr", name: "Français", locale: "fr-FR", playable: true,
    alphabet: split(LATIN),
    counts: counts(LATIN, [6, 4, 5, 4, 7, 3, 4, 3, 6, 2, 2, 5, 4, 6, 5, 4, 3, 6, 5, 5, 5, 3, 1, 2, 2, 2]),
  },
  es: {
    code: "es", name: "Español", locale: "es-ES", playable: true,
    alphabet: split("ABCDEFGHIJKLMNÑOPQRSTUVWXYZ"),
    //                         A B C D E F G H I J K L M N Ñ O P Q R S T U V W X Y Z
    counts: counts("ABCDEFGHIJKLMNÑOPQRSTUVWXYZ", [7, 3, 5, 5, 7, 2, 3, 2, 7, 2, 1, 5, 4, 7, 1, 7, 4, 1, 7, 6, 6, 4, 3, 1, 1, 1, 2]),
  },
  pt: {
    code: "pt", name: "Português", locale: "pt-BR", playable: true,
    alphabet: split(LATIN),
    counts: counts(LATIN, [8, 3, 5, 4, 8, 3, 3, 3, 5, 2, 2, 5, 4, 5, 7, 4, 2, 8, 5, 5, 3, 3, 2, 2, 2, 1]),
  },
  de: {
    code: "de", name: "Deutsch", locale: "de-DE", playable: true,
    // 26 harf + Ä Ö Ü alfabenin sonunda (27-29); ß, SS olarak yazılır
    alphabet: split("ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ"),
    //                               A B C D E F G H I J K L M N O P Q R S T U V W X Y Z Ä Ö Ü
    counts: counts("ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ", [5, 3, 4, 4, 9, 3, 4, 5, 5, 1, 3, 5, 3, 7, 4, 3, 1, 6, 5, 6, 4, 2, 3, 1, 1, 2, 2, 1, 2]),
  },
  it: {
    code: "it", name: "Italiano", locale: "it-IT", playable: true,
    // 21 harflik İtalyan alfabesi (J K W X Y yalnızca yabancı kelimelerde)
    alphabet: split("ABCDEFGHILMNOPQRSTUVZ"),
    //                       A B C D E F G H I L M N O P Q R S T U V Z
    counts: counts("ABCDEFGHILMNOPQRSTUVZ", [8, 3, 6, 4, 8, 3, 4, 2, 7, 5, 4, 6, 8, 5, 1, 7, 6, 7, 4, 3, 3]),
  },
};

export const LANG_ORDER: LangCode[] = ["tr", "en", "de", "fr", "es", "it", "pt"];
export const PLAYABLE_LANGS = LANG_ORDER.filter((c) => LANGS[c].playable);

/** Tarayıcı/telefon diline göre en uygun dil. */
export function detectLang(preferred: readonly string[] = []): LangCode {
  for (const p of preferred) {
    const code = p.toLowerCase().slice(0, 2) as LangCode;
    if (code in LANGS) return code;
  }
  return "en";
}

// ---- Etkin oyun dili ---------------------------------------------------
interface Active {
  pack: LangPack;
  index: Map<string, number>;
}

function activate(pack: LangPack): Active {
  return { pack, index: new Map(pack.alphabet.map((l, i) => [l, i])) };
}

let active = activate(LANGS.tr);

export function setGameLang(code: LangCode) {
  if (active.pack.code !== code) active = activate(LANGS[code]);
}

export const gameLang = (): LangPack => active.pack;
export const alphabet = (): string[] => active.pack.alphabet;
/** Harfin alfabedeki sırası (0'dan); alfabede yoksa -1. */
export const letterIndex = (l: string): number => active.index.get(l) ?? -1;
/** Harf değeri: alfabedeki sıra (1'den). */
export const letterValue = (l: string): number => (active.index.get(l) ?? -1) + 1;
