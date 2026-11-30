/**
 * Hediye mağazası: oyuncular çiple hediye alıp birbirine gönderir; hediye alan
 * isterse hediyesini çipe dönüştürür (değerin %80'i). Aradaki fark oyunda kalır.
 * İstemci ve sunucu (functions/) aynı kataloğu kullanır.
 */
export type GiftCategory = "erkek" | "kadin" | "herkes";

export interface Gift {
  id: string;
  emoji: string;
  category: GiftCategory;
  /** Çip değeri (100–1000). */
  value: number;
  /** Şaka hediye: altında esprili not gösterilir (gift_note_<id>). */
  joke?: boolean;
}

export const GIFTS: Gift[] = [
  // Erkeklere özel
  { id: "cay", emoji: "🍵", category: "erkek", value: 100 },
  { id: "top", emoji: "⚽", category: "erkek", value: 200 },
  { id: "parfum_e", emoji: "🧴", category: "erkek", value: 300 },
  { id: "gitar", emoji: "🎸", category: "erkek", value: 400 },
  { id: "araba", emoji: "🏎️", category: "erkek", value: 500 },
  // Kadınlara özel
  // Kimlik "gul" korunur (eski hediyeler bozulmasın); artık gülen kahve fincanı
  { id: "gul", emoji: "☕", category: "kadin", value: 100 },
  { id: "buket", emoji: "💐", category: "kadin", value: 200 },
  { id: "elbise", emoji: "👗", category: "kadin", value: 300 },
  { id: "canta", emoji: "👜", category: "kadin", value: 400 },
  { id: "yuzuk", emoji: "💍", category: "kadin", value: 500 },
  // Herkese
  { id: "abakus_h", emoji: "🧮", category: "herkes", value: 100, joke: true },
  { id: "buyutec", emoji: "🔍", category: "herkes", value: 200 },
  { id: "kalem", emoji: "✒️", category: "herkes", value: 300 },
  { id: "kupa", emoji: "🏆", category: "herkes", value: 500 },
  { id: "tac", emoji: "👑", category: "herkes", value: 1000 },
];

/** Hediye çipe dönüştürülünce değerin bu oranı verilir. */
export const GIFT_CONVERT_RATE = 0.8;

/** Mağazadan kaldırılan hediyeler: önceden alınmış olanlar görünmeye ve çipe dönüşmeye devam eder. */
const RETIRED_GIFTS: Gift[] = [
  // Fötr şapka artık Sosyete'nin simgesi; ruj mağazadan kaldırıldı
  { id: "ruj", emoji: "💄", category: "kadin", value: 300 },
  { id: "sapka", emoji: "🎩", category: "erkek", value: 300 },
  { id: "gozluk", emoji: "🕶️", category: "erkek", value: 300 },
  { id: "kahve", emoji: "☕", category: "herkes", value: 100 },
  { id: "abakus", emoji: "🧮", category: "erkek", value: 100, joke: true },
  { id: "saat", emoji: "⌚", category: "erkek", value: 750 },
  { id: "cikolata", emoji: "🍫", category: "kadin", value: 150 },
  { id: "kolye", emoji: "📿", category: "kadin", value: 750 },
  { id: "pasta", emoji: "🎂", category: "herkes", value: 200 },
  { id: "ayicik", emoji: "🧸", category: "herkes", value: 250 },
];
export const giftById = (id: string): Gift | undefined => GIFTS.find((g) => g.id === id) ?? RETIRED_GIFTS.find((g) => g.id === id);
/** Gönderilebilir (mağazada satılan) hediye mi? */
export const isGiftForSale = (id: string) => GIFTS.some((g) => g.id === id);
export const convertValue = (g: Gift | { value: number }) => Math.floor(g.value * GIFT_CONVERT_RATE);
