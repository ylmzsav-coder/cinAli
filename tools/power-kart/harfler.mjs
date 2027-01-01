/**
 * Kelimelerin Gücü kartlarında "Nasıl hesaplanır?" harfleri: Kök sayfasındaki (src/ui/StrokeDemo.tsx) çizimle aynı stil.
 * Hareketler birbirinden ayrık ve renkli; numara yok (01.01.2027'den beri), her hareketin rengi ayrı.
 * Altta harfin birleşik siyah hali ve kırmızı hareket sayısı. Harfler 60×80'lik kutuda çizilir.
 * kuyruk: kelimede Ç/Ş varsa bütün harfler aynı boyda çizilsin diye alt boşluk bırakılır.
 * Her hareket: [yol, dx, dy, rozetX, rozetY] (dx, dy: parça parça halde kayma).
 */
const V = "M12 8V72";
const E = [[V, -6, 0, 6, 40], ["M12 8H48", 7, 0, 38, 8], ["M12 40H42", 7, 0, 36, 40], ["M12 72H48", 7, 0, 38, 72]];
const A = [["M30 8L8 72", -5, 0, 13, 40], ["M30 8L52 72", 5, 0, 47, 40], ["M18 50H42", 0, 7, 30, 57]];
const C = [["M50 20A23 32 0 1 0 50 60", 0, 0, 7, 40]];
const S = [["M48 18C44 4 12 4 12 24C12 42 50 36 50 56C50 76 14 76 10 60", 0, 0, 31, 39]];
const O = [["M30 8A23 32 0 1 0 30.1 8Z", 0, 0, 7, 40]];
const G = [["M50 18A24 30 0 1 0 52 58L52 46", 0, 0, 5, 40], ["M52 44H34", -9, 0, 33, 31]];
const U = [["M12 8V70", -6, 0, 6, 40], ["M12 70H48", 0, 5, 30, 75], ["M48 8V70", 6, 0, 54, 40]];
const I = [["M30 8V72", 0, 0, 30, 40]];
const L = [["M14 8V72", -5, 0, 9, 40], ["M14 72H50", 6, 0, 38, 72]];
/** Üstünde işaret olan harflerde gövde kısalır (y 8–72 → 26–74). */
const low = (ss) => ss.map(([d, dx, dy, bx, by]) => [d, dx, dy, bx, by, true]);
const dots = [["M17 4V4.5", 0, 0, 3, 4], ["M43 4V4.5", 0, 0, 57, 4]];
const cedilla = ["M30 74V79Q41 80 39 87Q35 93 24 89", 0, 8, 54, 92];

export const HARF = {
  A, C, E, G, I, L, O, S, U,
  B: [[V, -6, 0, 6, 52], ["M12 8H30A15 16 0 0 1 30 40H12", 8, -2, 50, 22], ["M12 40H34A16 16 0 0 1 34 72H12", 8, 4, 55, 60]],
  Ç: [...C, cedilla],
  D: [[V, -6, 0, 6, 40], ["M12 8H22A28 32 0 0 1 22 72H12", 7, 0, 56, 40]],
  F: [[V, -6, 0, 6, 40], ["M12 8H48", 7, 0, 38, 8], ["M12 40H42", 7, 0, 36, 40]],
  Ğ: [...low(G), ["M15 2Q30 18 45 2", 0, 0, 57, 5]],
  H: [[V, -6, 0, 6, 28], ["M48 8V72", 6, 0, 54, 28], ["M12 40H48", 0, 0, 30, 40, false, "M18 40H42"]],
  İ: [["M30 21V72", 0, 0, 30, 48], ["M30 1V1.5", 0, 0, 46, 2]],
  J: [["M42 8V54A16 17 0 0 1 10 56", 0, 0, 42, 34]],
  K: [[V, -6, 0, 6, 40], ["M48 8L14 42", 6, -2, 42, 19], ["M26 32L50 72", 4, 5, 44, 60]],
  M: [["M8 72V8", -5, 0, 3, 50], ["M8 8L30 46", 2, 0, 19, 23], ["M52 8L30 46", -2, 6, 41, 29], ["M52 8V72", 5, 0, 57, 50]],
  N: [["M12 72V8", -6, 0, 6, 50], ["M12 8L48 72", 0, 0, 30, 40, false, "M16 15L44 65"], ["M48 72V8", 6, 0, 54, 30]],
  Ö: [...low(O), ...dots],
  P: [[V, -6, 0, 6, 52], ["M12 8H32A16 16 0 0 1 32 40H12", 8, 0, 55, 24]],
  R: [[V, -6, 0, 6, 52], ["M12 8H32A16 16 0 0 1 32 40H12", 8, -2, 55, 22], ["M28 40L50 72", 4, 5, 45, 62]],
  Ş: [...S, cedilla],
  T: [["M8 8H52", 0, 0, 30, 8], ["M30 8V72", 0, 6, 30, 50, false, "M30 20V72"]],
  Ü: [...low(U), ...dots],
  V: [["M8 8L30 72", -4, 0, 14, 40], ["M52 8L30 72", 4, 0, 46, 40]],
  Y: [["M8 8L30 40", -3, -3, 15, 19], ["M52 8L30 40", 3, -3, 45, 19], ["M30 40V72", 0, 4, 30, 62]],
  Z: [["M10 8H50", 0, -3, 30, 5], ["M50 8L10 72", 0, 0, 30, 40, false, "M46 15L14 65"], ["M10 72H50", 0, 3, 30, 75]],
};
export const RENK = ["#e53935", "#1e88e5", "#43a047", "#fb8c00", "#8e24aa"];
const LOW = "translate(0 21) scale(1 .73)";

/** Harfin çizimi: parca = renkli ve numaralı, değilse birleşik siyah. */
export function harfSvg(ch, parca, attrs = "", kuyruk = "ÇŞ".includes(ch)) {
  const ss = HARF[ch];
  if (!ss) throw new Error("Çizimi olmayan harf: " + ch);
  const alt = kuyruk ? 112 : 88;
  let p = "", n = "";
  ss.forEach(([d, dx, dy, bx, by, l, dp], i) => {
    const kay = parca ? `translate(${dx} ${dy})` : "";
    p += `<path d="${parca && dp ? dp : d}" transform="${kay} ${l ? LOW : ""}" fill="none" stroke="${parca ? RENK[i] : "#222"}" stroke-width="${parca ? 7.5 : 8}" stroke-linecap="round" stroke-linejoin="round"/>`;
    const y = l ? 21 + by * 0.73 : by;
    n += `<circle cx="${bx}" cy="${y}" r="9" fill="#fff" stroke="${RENK[i]}" stroke-width="2.6"/><text x="${bx}" y="${y + 4.6}" text-anchor="middle" font-size="13" font-weight="800" fill="#111">${i + 1}</text>`;
  });
  // Numaralar çizilmez: her hareketin ayrı rengi yeterli (kullanıcının isteği, 01.01.2027).
  return `<svg viewBox="-8 -10 76 ${alt + 8}" ${attrs}>${p}</svg>`;
}
