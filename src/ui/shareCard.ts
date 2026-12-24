/**
 * Kök sayfasındaki sonuç kartını resim (PNG) olarak çizer ve paylaşır.
 * Facebook gibi uygulamalar hazır yazıyı almadığı için yazı ayrıca panoya kopyalanır.
 */
import { Capacitor } from "@capacitor/core";
import { Share } from "@capacitor/share";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { drawCinaliTile } from "./cinali";

export interface CardData {
  title: string;
  letters: string[];
  subs: (number | string)[];
  line: string;
  total: number;
  root: number;
  totalLabel: string;
  rootLabel: string;
  footer: string;
}

const W = 1080;
const PAD = 60;

export function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** Uzun hesap satırını " + " ve " → " yerlerinden bölerek satırlara ayırır. */
function wrap(g: CanvasRenderingContext2D, text: string, max: number): string[] {
  const parts = text.split(/(?= [+→=] )/);
  const lines: string[] = [];
  let cur = "";
  for (const p of parts) {
    if (cur && g.measureText(cur + p).width > max) { lines.push(cur); cur = p.trimStart(); } else cur += p;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Sonuç kartını çizer (ekrandaki kartın düzeni: başlık, harf taşları, hesap, toplam ve kök değeri). */
export function drawCard(d: CardData): HTMLCanvasElement {
  const font = getComputedStyle(document.body).fontFamily || "sans-serif";
  const c = document.createElement("canvas");
  const g0 = c.getContext("2d")!;
  // Taş boyu: harf sayısına göre küçülür
  const n = Math.max(1, d.letters.length);
  const gap = 14;
  const tile = Math.min(120, Math.floor((W - 2 * PAD - 40 - gap * (n - 1)) / n));
  g0.font = `500 44px ${font}`;
  const lines = wrap(g0, d.line, W - 2 * PAD - 40);
  const H = PAD + 90 + tile * 1.25 + 40 + lines.length * 60 + 30 + 230 + 40 + 60 + PAD;
  c.width = W;
  c.height = Math.round(H);
  const g = c.getContext("2d")!;
  // Zemin: koyu yeşil, altın çerçeve
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#1b6b43");
  bg.addColorStop(1, "#0b3d24");
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  roundRect(g, 24, 24, W - 48, H - 48, 36);
  g.lineWidth = 5;
  g.strokeStyle = "rgba(255, 193, 7, 0.7)";
  g.stroke();
  let y = PAD + 50;
  // Başlık
  g.fillStyle = "#ffb300";
  g.font = `800 56px ${font}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(d.title, W / 2, y);
  y += 70;
  // Harf taşları
  const rowW = n * tile + (n - 1) * gap;
  let x = (W - rowW) / 2;
  const th = tile * 1.25;
  d.letters.forEach((l, i) => {
    g.save();
    g.shadowColor = "rgba(0,0,0,0.35)";
    g.shadowOffsetY = 5;
    const tg = g.createLinearGradient(0, y, 0, y + th);
    tg.addColorStop(0, "#fffdf5");
    tg.addColorStop(1, "#efe6cc");
    g.fillStyle = tg;
    roundRect(g, x, y, tile, th, tile * 0.16);
    g.fill();
    g.restore();
    g.fillStyle = "#222";
    g.font = `800 ${Math.round(tile * 0.52)}px ${font}`;
    g.fillText(l, x + tile / 2, y + th * 0.4);
    g.fillStyle = "#c62828";
    g.font = `800 ${Math.round(tile * 0.3)}px ${font}`;
    g.fillText(String(d.subs[i] ?? ""), x + tile / 2, y + th * 0.8);
    x += tile + gap;
  });
  y += th + 50;
  // Hesap satırı
  g.fillStyle = "#fff";
  g.font = `500 44px ${font}`;
  for (const ln of lines) { g.fillText(ln, W / 2, y); y += 60; }
  y += 10;
  // Toplam ve kök değeri (sarı kutular, kırmızı sayılar)
  const bw = 260, bh = 210, bgap = 40;
  [[d.totalLabel, d.total], [d.rootLabel, d.root]].forEach(([label, val], i) => {
    const bx = W / 2 - bw - bgap / 2 + i * (bw + bgap);
    const yg = g.createLinearGradient(0, y, 0, y + bh);
    yg.addColorStop(0, "#ffd54f");
    yg.addColorStop(1, "#f9a825");
    g.fillStyle = yg;
    roundRect(g, bx, y, bw, bh, 34);
    g.fill();
    g.fillStyle = "#111";
    g.font = `700 36px ${font}`;
    g.fillText(String(label), bx + bw / 2, y + 45);
    g.fillStyle = "#c62828";
    g.font = `800 120px ${font}`;
    g.fillText(String(val), bx + bw / 2, y + 135);
  });
  y += bh + 60;
  // Alt yazı: oyunun adı ve adresi
  g.fillStyle = "rgba(255,255,255,0.85)";
  g.font = `600 34px ${font}`;
  g.fillText(d.footer, W / 2, y);
  return c;
}

const toBlob = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("png"))), "image/png"));

/**
 * Kartı resim olarak paylaşır; yazı panoya da kopyalanır.
 * Sonuç: "shared" (paylaşım menüsü açıldı), "saved" (resim indirildi), "cancel".
 */
export async function shareCard(d: CardData, text: string, dialogTitle: string): Promise<"shared" | "saved" | "cancel"> {
  const name = `kok-degeri-${d.letters.join("").toLocaleLowerCase("tr") || "kart"}.png`;
  return shareCanvas(drawCard(d), name, text, dialogTitle);
}

/**
 * Çizilmiş bir resmi paylaşım menüsüyle paylaşır (Android: Capacitor, web: navigator.share);
 * menü yoksa resim indirilir. Yazı panoya da kopyalanır.
 */
export async function shareCanvas(canvas: HTMLCanvasElement, name: string, text: string, dialogTitle: string): Promise<"shared" | "saved" | "cancel"> {
  // Yazı panoya kopyalanmaz (kullanıcının isteği, 22.12.2026: telefonun "Kopyalandı" uyarısı çıkmasın); yazı paylaşımla birlikte gider
  try {
    if (Capacitor.isNativePlatform()) {
      const data = canvas.toDataURL("image/png").split(",")[1];
      const f = await Filesystem.writeFile({ path: name, data, directory: Directory.Cache });
      await Share.share({ title: "Word Uzay Okey", text, files: [f.uri], dialogTitle });
      return "shared";
    }
    const file = new File([await toBlob(canvas)], name, { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], text, title: "Word Uzay Okey" });
      return "shared";
    }
    // Paylaşım menüsü yoksa resim indirilir
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return "saved";
  } catch {
    return "cancel";
  }
}

/**
 * Sayfadan alınmış bir ekran görüntüsünü profil kartı gibi dik bir karta yerleştirir
 * (yeşil zemin, altın çerçeve, üstte oyunun adı, altta bağlantı). Çok geniş/basık resimleri
 * WhatsApp küçük önizleme gibi gösterip büyütmeye açmıyor; kart en az kare olur.
 */
export function framedCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const font = getComputedStyle(document.body).fontFamily || "sans-serif";
  // Boş alan kalmasın (kullanıcının isteği, 22.12.2026): kart neredeyse tüm genişliği kaplar, yükseklik karta göre
  const inner = W - 88;
  const s = Math.min(inner / src.width, 1.6);
  const iw = Math.round(src.width * s), ih = Math.round(src.height * s);
  const head = 140, foot = 110;
  const H = head + ih + foot;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#1b6b43");
  bg.addColorStop(1, "#0b3d24");
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  roundRect(g, 24, 24, W - 48, H - 48, 36);
  g.lineWidth = 5;
  g.strokeStyle = "rgba(255, 193, 7, 0.7)";
  g.stroke();
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#ffb300";
  g.font = `900 64px ${font}`;
  // Sonunda Cin Ali taşı (kullanıcının isteği)
  const tw = g.measureText("WORD UZAY OKEY").width, tileW = 50, tileH = 66, ty = 24 + head / 2 + 10;
  const tx0 = (W - (tw + 14 + tileW)) / 2;
  g.fillText("WORD UZAY OKEY", tx0 + tw / 2, ty);
  drawCinaliTile(g, tx0 + tw + 14, ty - tileH / 2 - 3, tileW, tileH, 9);
  const top = head + Math.max(0, Math.round((H - head - foot - ih) / 2));
  g.drawImage(src, (W - iw) / 2, top, iw, ih);
  g.fillStyle = "#ffd54f";
  g.font = `700 38px ${font}`;
  g.fillText("🎮 ylmzsav-coder.github.io/cinAli", W / 2, H - 24 - foot / 2);
  return c;
}
