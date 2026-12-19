/**
 * En çok oynanan oyun (profil ve Akış'taki "En çok oynadığı"; cihazda ve sunucuda aynı hesap).
 * Word Okey sayısı toplamdan Uzay, Çiftetelli ve Pişti düşülerek bulunur (onlar da masa sayısına girer).
 * Eşitlikte listede önce gelen seçilir; Pişti sonda olduğu için yalnızca diğerlerinden açıkça fazlaysa seçilir.
 */
export type FavGame = "okey" | "w101" | "uzay" | "cifte" | "pisti";

export interface PlayCounts { tables: number; w101: number; uzay: number; cifte: number; pisti: number }

export function pickFavorite(c: PlayCounts): FavGame | null {
  const counts: [FavGame, number][] = [
    ["okey", Math.max(0, c.tables - c.uzay - c.cifte - c.pisti)],
    ["w101", c.w101],
    ["uzay", c.uzay],
    ["cifte", c.cifte],
    ["pisti", c.pisti],
  ];
  const best = counts.reduce((a, b) => (b[1] > a[1] ? b : a));
  return best[1] > 0 ? best[0] : null;
}

/**
 * Başarı oranı listesi (kullanıcının kararı, Aralık 2026): en çok oynadığı oyun Pişti olan oyuncu
 * "Başarı oranı en yüksekler" listesine giremez. Pişti oyunları yine profile ve başarı oranına işlenir.
 */
export const rateListAllowed = (c: PlayCounts) => pickFavorite(c) !== "pisti";
