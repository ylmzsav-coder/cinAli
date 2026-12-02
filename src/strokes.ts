/**
 * Kelimenin Sayısı: her harf, kalemin kaç hareketle yazıldığına göre sayılır (büyük harf).
 * Toplamın rakamları tek basamak kalana dek toplanır (sayı kökü).
 * U 3 hareket (sol dikey, alt yatay, sağ dikey: | _ |); Ü = U + iki nokta = 5.
 * B 3 hareket (dikey çizgi, üst kavis, alt kavis).
 */
export const STROKES: Record<string, number> = {
  C: 1, I: 1, J: 1, O: 1, S: 1,
  Ç: 2, D: 2, G: 2, İ: 2, L: 2, P: 2, Ş: 2, T: 2, V: 2, Q: 2, X: 2,
  A: 3, B: 3, F: 3, Ğ: 3, H: 3, K: 3, N: 3, Ö: 3, R: 3, U: 3, Y: 3, Z: 3,
  E: 4, M: 4, W: 4,
  Ü: 5,
};

/** Türkçe büyük harfe çevirir ve yalnızca sayılabilen harfleri bırakır. */
export function strokeLetters(word: string): string[] {
  return [...word.toLocaleUpperCase("tr")].filter((ch) => ch in STROKES);
}

/** Sayı kökü: 25 → 7, 16 → 7. */
export function digitalRoot(n: number): number {
  return n <= 0 ? 0 : 1 + ((n - 1) % 9);
}

export function wordNumber(word: string) {
  const letters = strokeLetters(word);
  const parts = letters.map((l) => STROKES[l]);
  const total = parts.reduce((s, n) => s + n, 0);
  return { letters, parts, total, root: digitalRoot(total) };
}

/** Uzayla ilgili altı kelime: hepsi 16 hareket, sayısı 7. */
export const SPACE_WORDS = ["ZAMAN", "GALAKSİ", "GÜNEŞ", "DÜNYA", "EVREN", "KAİNAT"];

/** Enerji üçlüsü: üçü de 17 hareket, kök değeri 8 (birbiriyle ilgili üç kelimede aynı kök: 81'de 1 ihtimal). */
export const ENERGY_WORDS = ["ŞİMŞEK", "YILDIRIM", "ENERJİ"];

/** Deniz 16'lısı: 83 deniz canlısı adından kök değeri 7 olanların tam 16 hareketli sekizi. */
export const SEA_WORDS = ["BALİNA", "AHTAPOT", "SÜBYE", "İSKORPİT", "TRANÇA", "MORİNA", "KOFANA", "SİNARİT"];

/** Balık 17'lisi: aynı 83 canlıdan kök değeri 8 olan beş balık; beşi de tam 17 hareket. */
export const FISH_WORDS = ["İSTAVRİT", "LÜFER", "KALKAN", "MEZGİT", "ÇİNEKOP"];

/** Kuş 16'lısı: uçan kuş adlarından tam 16 hareketli (kök 7) olanlar; öğretmenin isteğiyle kanatlı YARASA, HUDHUD, PEGASUS ve en altta ARI (toplam 7) da burada (Kanatlı 16'lısı). */
export const BIRD16_WORDS = ["KARTAL", "ATMACA", "KUMRU", "İSKETE", "SÜLÜN", "KOLİBRİ", "YARASA", "HUDHUD", "PEGASUS", "ARI"];

/** Kanatlı 17'lisi: kuşlardan tam 17 hareketli (kök 8) olanlar; öğretmenin isteğiyle TOYKUŞU ve MELEK de burada. */
export const BIRD17_WORDS = ["BAYKUŞ", "KEKLİK", "BILDIRCIN", "BALIKÇIL", "KUZGUN", "ŞAKRAK", "EBABİL", "TOYKUŞU", "MELEK"];

/** Kara 16'lısı: kara hayvanı adlarından tam 16 hareketli (kök 7) olanlar; en altta toplamı 7 olan AYI, FİL (uçan YARASA ve ARI kanatlılarda). */
export const LAND16_WORDS = ["KAPLAN", "ZEBRA", "CEYLAN", "KARACA", "BUZAĞI", "KANGAL", "MİDİLLİ", "ALPAKA", "LEMUR", "GERBİL", "ÇİNÇİLA", "İGUANA", "AYI", "FİL"];

/** Kara 17'lisi: aynı kara hayvanlarından tam 17 hareketli (kök 8) olanlar. */
export const LAND17_WORDS = ["SUAYGIRI", "KOKARCA", "KUNDUZ", "KARINCA"];

/** Bitki 16'lısı: çiçek ve ağaç adlarından tam 16 hareketli (kök 7) olanlar; en altta kökü 7 olan DUT (7) ve MANDALİNA (25). */
export const PLANT16_WORDS = ["ŞEBBOY", "ORTANCA", "BADEM", "AKASYA", "HURMA", "BAOBAB", "BAMBU", "ABANOZ", "DEFNE", "DUT", "MANDALİNA"];

/** Bitki 17'lisi: çiçek ve ağaç adlarından tam 17 hareketli (kök 8) olanlar. */
export const PLANT17_WORDS = ["LEYLAK", "AÇELYA", "ÇİĞDEM", "NAVRUZ", "MİMOZA", "KAKTÜS", "ADAÇAYI", "KADİFE", "KALANŞO", "ZEYTİN", "YAPRAK", "ÜZÜM"];

/** Işıkla ilgili on iki kelime: hepsinin kök değeri 7 (ELEKTİRİK ve AMPÜL öğretmenin yazılışıyla; GÜNEŞ uzay altılısında). */
export const LIGHT_WORDS = ["IŞIK", "IŞIN", "ELEKTİRİK", "AMPÜL", "PARLAK", "KOR", "ABAJUR", "EKRAN", "ŞALTER", "VOLT", "VAT", "AMPER"];

/** Meyve ve sebze 7'lileri (kök 7): üstte meyveler, altta sebzeler. */
export const FRUIT7_WORDS = ["ANANAS", "HURMA", "PAPAYA", "BADEM", "DOMBAY", "MİSKET", "DUT", "MANDALİNA", "FRAMBUAZ", "YABANMERSİNİ"];
export const VEG7_WORDS = ["ISPANAK", "BAMYA", "ŞALGAM", "MERCİMEK", "KUŞKONMAZ", "YERELMASI", "SİVRİBİBER"];

/** Meyve ve sebze 8'lileri (kök 8): üstte meyveler, altta sebzeler. */
export const FRUIT8_WORDS = ["ÜZÜM", "KARPUZ", "ZEYTİN", "ALIÇ", "LİÇİ", "ANTEPFISTIĞI", "HİNDİSTANCEVİZİ"];
export const VEG8_WORDS = ["DOMATES", "PATLICAN", "PATATES", "LAHANA"];

/** Ülke 7'lileri (kök 7): tam 16 olan sekiz ülke, altında toplamı 7 olan dört ülke. */
export const COUNTRY7_WORDS = ["BOLİVYA", "FRANSA", "İSVİÇRE", "JAPONYA", "KENYA", "MALAVİ", "SURİYE", "UGANDA", "ÇİN", "ÇAD", "FAS", "LAOS"];

/** Ülke 8'lileri (kök 8): tam 17 olan sekiz ülke, altında toplamı 8 olan iki ülke. */
export const COUNTRY8_WORDS = ["ESTONYA", "FİLİSTİN", "GUYANA", "İSPANYA", "KANADA", "KUVEYT", "RUANDA", "UMMAN", "FİJİ", "ŞİLİ"];

/** İl 7'lileri (kök 7): Türkiye'nin 81 ilinden dördü, dördü de tam 16. */
export const CITY7_WORDS = ["ÇANKIRI", "ELAZIĞ", "KOCAELİ", "MANİSA"];

/** İl 8'lileri (kök 8): tam 17 olan altı il, VAN (8), en altta toplamı 26 olan üç il. */
export const CITY8_WORDS = ["AMASYA", "BİLECİK", "BURDUR", "MARDİN", "MERSİN", "TUNCELİ", "VAN", "ÇANAKKALE", "DİYARBAKIR", "KIRKLARELİ"];

/** İstanbul 7'lileri (kök 7): 39 ilçeden yedisi; önce tam 16 olan dördü. */
export const IST7_WORDS = ["ADALAR", "ÇATALCA", "KARTAL", "PENDİK", "GÜNGÖREN", "KAĞITHANE", "BAHÇELİEVLER"];

/** İstanbul 8'lileri (kök 8): BEYKOZ (17), ÇEKMEKÖY ve SANCAKTEPE (26). */
export const IST8_WORDS = ["BEYKOZ", "ÇEKMEKÖY", "SANCAKTEPE"];

/** İstanbul mahalleleri (açık adres veri setinden, 780 farklı mahalle adı): tam 16 hareket (kök 7) olanlar. */
export const MAH16_WORDS = ["ATALAR", "BAKLACI", "BOYALIK", "BUCAKLI", "CEVİZLİ", "ÇATAKLI", "ÇİFTLİK", "ELMALI", "FERAH", "FINDIKLI", "GÜVEN", "HASANLI", "HOBYAR", "İNKILAP", "İNÖNÜ", "İSTASYON", "KALEM", "KANLICA", "KAVACIK", "KOÇULLU", "KULELİ", "MADEN", "MASLAK", "ORHANLI", "ÖRNEK", "POSTANE", "SALACAK", "SOFULAR", "ŞEYHLİ", "TAŞOLUK", "TOPAĞACI", "TOPSELVİ", "YUKARI", "ZAFER"];

/** İstanbul mahalleleri: tam 17 hareket (kök 8) olanlar. */
export const MAH17_WORDS = ["AKALAN", "ALİBEY", "ALİPAŞA", "ANADOLU", "ATİKALİ", "AVCIKORU", "BAĞLAR", "BAKLALI", "BEBEK", "CENNET", "ÇELEBİ", "ÇİĞDEM", "DOĞANCILI", "EĞİTİM", "EMİRLİ", "ETİLER", "FENER", "GÜRSEL", "HARAÇÇI", "İCADİYE", "İSTİKLAL", "İSTİNYE", "KAVAKLI", "KİRAZLI", "KULOĞLU", "LEVENT", "MERVE", "NAKKAŞ", "NİŞANCA", "ORMANLI", "SORTULLU", "SÜMER", "ŞAMLAR", "TANTAVİ", "YAYLALI", "YILDIRIM"];
