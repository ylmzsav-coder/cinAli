/**
 * Kelimenin Sayısı: her harf, kalemin kaç hareketle yazıldığına göre sayılır (büyük harf).
 * Toplamın rakamları 10 ya da daha küçük olana dek toplanır (sayı kökü): kök sayısı 1'den 10'a kadardır,
 * 10 kalır, 1'e inmez (kullanıcının kararı, 31.12.2026; önce 1'den 9'a idi).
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

/** Sayı kökü (1–10): 25 → 7, 16 → 7, 19 → 10, 28 → 10. */
export function digitalRoot(n: number): number {
  if (n <= 0) return 0;
  while (n > 10) n = [...String(n)].reduce((a, d) => a + Number(d), 0);
  return n;
}

export function wordNumber(word: string) {
  const letters = strokeLetters(word);
  const parts = letters.map((l) => STROKES[l]);
  const total = parts.reduce((s, n) => s + n, 0);
  return { letters, parts, total, root: digitalRoot(total) };
}

/** Uzay 19'lusu: hepsinin kök değeri 7 (16, 25 ya da 34 hareket; KAPSÜL ve İSTASYON yerine ZAMAN YOLU ve ZAMAN TÜNELİ, kullanıcının isteği 31.12.2026); Kelimelerin Gücü'ndeki UZAY 19'LU kartıyla aynı sıra (kullanıcının isteği, 30.12.2026). */
export const SPACE_WORDS = ["ZAMAN", "DÜNYA", "GÜNEŞ", "EVREN", "KAİNAT", "GALAKSİ", "GÖKADA", "PLANET", "GÖKTAŞI", "ASTRONOT", "KUASAR", "KOZMİK", "MEKİK", "ANDROMEDA", "KARA DELİK", "ZAMAN YOLU", "TAKIMYILDIZ", "ÇOBANYILDIZI", "ZAMAN TÜNELİ"];
/** Eskiden listenin altında ayrı satırdı; KARA DELİK artık SPACE_WORDS içinde. */
export const SPACE_EXTRA_WORDS: string[] = [];

/** Enerji 19'u: hepsinin kök değeri 8; Kelimelerin Gücü'ndeki ENERJİ 19'U kartıyla aynı sıra (kullanıcının isteği, 31.12.2026). */
export const ENERGY_WORDS = ["ŞİMŞEK", "YILDIRIM", "ENERJİ", "FENER", "SANTRAL", "PLAZMA", "HALOJEN", "OSİLATÖR", "TELEVİZYON", "JENERATÖR", "AYDINLATMA", "TOPRAKLAMA", "ELEKTROLİZ", "POWERBANK", "ENDÜKTANS", "LED", "ISITICI", "OHM", "DUY"];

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

/** Işıkla ilgili on bir kelime: hepsinin kök değeri 7 (ELEKTİRİK ve AMPÜL kullanıcının yazılışıyla). KOR çıktı; GÜNEŞ uzay listesine taşındı; sıra kullanıcının isteğiyle (30.12.2026). */
export const LIGHT_WORDS = ["IŞIK", "IŞIN", "VOLT", "VAT", "FİŞ", "AMPÜL", "ABAJUR", "AMPER", "ŞALTER", "LİTYUM", "GİGAVAT", "DİRENÇ", "İLETİM", "TRİSTÖR", "ŞOFBEN", "ELEKTİRİK", "TRANSFORMATÖR", "HİDROELEKTRİK", "ELEKTROMANYETİK"];

/** Ülke 7'lileri (kök 7): tam 16 olan sekiz ülke, altında toplamı 7 olan dört ülke. */
export const COUNTRY7_WORDS = ["BOLİVYA", "FRANSA", "İSVİÇRE", "JAPONYA", "KENYA", "MALAVİ", "SURİYE", "UGANDA", "ÇİN", "ÇAD", "FAS", "LAOS"];

/** Ülke 8'lileri (kök 8): tam 17 olan sekiz ülke, altında toplamı 8 olan iki ülke. */
export const COUNTRY8_WORDS = ["ESTONYA", "FİLİSTİN", "GUYANA", "İSPANYA", "KANADA", "KUVEYT", "RUANDA", "UMMAN", "FİJİ", "ŞİLİ"];

/** Deniz 16'lısı: dünya denizlerinin yalın adlarından ("Denizi" olmadan) tam 16 hareketli (kök 7) olanlar. */
export const SEA16_WORDS = ["KUZEY", "BEYAZ", "DOĞU ÇİN", "FİLİPİN", "TASMAN", "MAWSON"];

/** Denizler kök 8, yalın adlar: tam 17 olanlar ve DOĞU SİBİRYA (26), SARI (8) (kullanıcının isteği); PECHORA özgün (Latin) yazılışıyla (kullanıcının isteği; Türkçe "Peçora" 15).
 *  UMMAN (Arap Denizi), TRAKYA, İKARYA, NATUNA: Türkçe yazılışlarıyla tam 17; kök 8 denizler 19'a tamamlandı (kullanıcının isteği, 26.12.2026). */
export const SEA17_WORDS = ["BERİNG", "LAKADİV", "PECHORA", "UMMAN", "TRAKYA", "İKARYA", "NATUNA", "DOĞU SİBİRYA", "SARI"];

/** Denizler, adın tamamıyla ("… Denizi"): kök değeri 7 olanlar. */
export const SEAFULL7_WORDS = ["İYON DENİZİ", "SULU DENİZİ", "CAVA DENİZİ", "SAVU DENİZİ", "SOMOV DENİZİ", "LİGURYA DENİZİ", "BALEAR DENİZİ", "ALBORAN DENİZİ", "İRLANDA DENİZİ", "WADDEN DENİZİ", "MERCAN DENİZİ", "KİLİKYA DENİZİ", "BELLİNGSHAUSEN DENİZİ"];

/** Denizler, adın tamamıyla: kök değeri 8 olanlar. */
export const SEAFULL8_WORDS = ["KARADENİZ", "EGE DENİZİ", "JAPON DENİZİ", "BALİ DENİZİ", "SCOTİA DENİZİ", "DAVİS DENİZİ", "BARENTS DENİZİ", "CELEBES DENİZİ", "KARAYİP DENİZİ", "HALMAHERA DENİZİ"];

/** Dağlar: bilinen 142 dağ ve sıradağın yalın adlarından ("Dağı" olmadan; DAĞI = 9, kökü değiştirmez) kök değeri 7 olanlar. Bazıları özgün yazılışıyla. */
export const MOUNTAIN7_WORDS = ["ULUDAĞ", "ZİGANA", "DENALİ", "VEZÜV", "KENYA", "OLYMPUS", "MUSALA", "TRİGLAV", "TUBKAL", "ALPLER", "ANDLAR", "KAFKAS", "SPİL", "KARACA DAĞI", "DHAULAGİRİ", "PUNCAK JAYA", "KAÇKARLAR", "TOROS DAĞLARI", "KANGCHENJUNGA"];

/** Dağlar: aynı listeden kök değeri 8 olanlar. */
export const MOUNTAIN8_WORDS = ["ARARAT", "SÜPHAN", "KAÇKAR", "ARAFAT", "KAİLASH", "FİTZ ROY", "RİNJANİ", "BALKAN", "APPALAŞ", "KUNLUN", "CUDİ", "TUR", "ANNAPURNA", "ŞİŞAPANGMA", "TENDÜREK", "RUWENZORİ", "APENİNLER", "KAZ DAĞLARI", "NUR DAĞLARI"];

/** İstanbul mahalleleri (açık adres veri setinden, 780 farklı mahalle adı): tam 16 hareket (kök 7) olanlar. */
export const MAH16_WORDS = ["ATALAR", "BAKLACI", "BOYALIK", "BUCAKLI", "CEVİZLİ", "ÇATAKLI", "ÇİFTLİK", "ELMALI", "FERAH", "FINDIKLI", "GÜVEN", "HASANLI", "HOBYAR", "İNKILAP", "İNÖNÜ", "İSTASYON", "KALEM", "KANLICA", "KAVACIK", "KOÇULLU", "KULELİ", "MADEN", "MASLAK", "ORHANLI", "ÖRNEK", "POSTANE", "SALACAK", "SOFULAR", "ŞEYHLİ", "TAŞOLUK", "TOPAĞACI", "TOPSELVİ", "YUKARI", "ZAFER"];

/** Okyanuslar: tam 16 (kök 7) olan iki ad. */
export const OCEAN16_WORDS = ["PASİFİK", "ARKTİK"];

/** Okyanuslar: tam 17 (kök 8) olan iki ad. */
export const OCEAN17_WORDS = ["GÜNEY", "OKYANUS"];

/** İstanbul mahalleleri: tam 17 hareket (kök 8) olanlar. */
export const MAH17_WORDS = ["AKALAN", "ALİBEY", "ALİPAŞA", "ANADOLU", "ATİKALİ", "AVCIKORU", "BAĞLAR", "BAKLALI", "BEBEK", "CENNET", "ÇELEBİ", "ÇİĞDEM", "DOĞANCILI", "EMİRLİ", "ETİLER", "FENER", "GÜRSEL", "HARAÇÇI", "İCADİYE", "İSTİKLAL", "İSTİNYE", "KAVAKLI", "KİRAZLI", "KULOĞLU", "LEVENT", "MERVE", "NAKKAŞ", "NİŞANCA", "ORMANLI", "SÜMER", "ŞAMLAR", "TANTAVİ", "YAYLALI", "YILDIRIM"];
