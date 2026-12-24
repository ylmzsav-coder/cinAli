/**
 * Logodaki "OKEY" yazısının sonundaki Cin Ali taşı (okey taşındaki çöp adam, public/joker.svg;
 * kullanıcının isteği, 24.12.2026). Paylaşılan resimler için önceden yüklenir.
 */
export const CINALI_SRC = `${import.meta.env.BASE_URL}cinali-kalem.svg`; // logolarda elinde kalemle (okey taşında joker.svg)

let img: HTMLImageElement | null = null;
let loading: Promise<HTMLImageElement | null> | null = null;

export function cinaliImage(): Promise<HTMLImageElement | null> {
  if (typeof Image === "undefined") return Promise.resolve(null);
  if (!loading) {
    loading = new Promise((res) => {
      const im = new Image();
      im.onload = () => { img = im; res(im); };
      im.onerror = () => res(null);
      im.src = CINALI_SRC;
    });
  }
  return loading;
}
void cinaliImage();

/** Krem rengi taşın üzerine Cin Ali'yi çizer (yüklenmediyse yalnızca taş). */
export function drawCinaliTile(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.save();
  g.shadowColor = "rgba(0,0,0,0.35)";
  g.shadowOffsetY = Math.max(2, h * 0.05);
  const tg = g.createLinearGradient(0, y, 0, y + h);
  tg.addColorStop(0, "#fffdf5");
  tg.addColorStop(1, "#efe6cc");
  g.fillStyle = tg;
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
  g.fill();
  g.restore();
  if (img) {
    // joker.svg oranı 124 × 206
    const ih = h * 0.82, iw = ih * (124 / 206);
    g.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
  }
}
