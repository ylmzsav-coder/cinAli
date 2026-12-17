/**
 * Akış'taki oyuncu kartını paylaşılacak resim (PNG) olarak çizer: üstte renkli WORD UZAY OKEY logosu,
 * fotoğraf (yoksa baş harf), ad, seviye, en çok oynanan oyun, galibiyet / yenilgi, takipçi sayıları;
 * altta oyunun adresi. Paylaşan oyuncu, resmi gören arkadaşlarını oyuna davet etmiş olur.
 */
import { rateTier } from "../economy/tables";
import { LETTERS, UZAY } from "./BrandLogo";
import { roundRect, shareCanvas } from "./shareCard";

export const GAME_LINK = "https://ylmzsav-coder.github.io/cinAli/";

export interface ProfileCardData {
  name: string;
  photo: string | null;
  rate: number;
  tierLabel: string;
  /** Satırlar: [etiket, değer] */
  rows: [string, string][];
  /** Davet cümlesi (adresin üstünde) */
  invite: string;
  footer: string;
}

const W = 1080;
const H = 1350;

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((ok) => {
    const img = new Image();
    if (!src.startsWith("data:") && !src.startsWith("blob:")) img.crossOrigin = "anonymous";
    img.onload = () => ok(img);
    img.onerror = () => ok(null);
    img.src = src;
  });
}

/** Metni kutuya sığacak kadar küçültür. */
function fit(g: CanvasRenderingContext2D, text: string, weight: number, size: number, max: number, font: string) {
  let s = size;
  g.font = `${weight} ${s}px ${font}`;
  while (s > 20 && g.measureText(text).width > max) { s -= 2; g.font = `${weight} ${s}px ${font}`; }
}

function drawLogo(g: CanvasRenderingContext2D, y: number, font: string) {
  const tile = 78, th = 96, gap = 8, wordGap = 26;
  g.font = `900 70px ${font}`;
  const okeyW = g.measureText("OKEY").width;
  const total = 8 * tile + 6 * gap + wordGap + wordGap + okeyW;
  let x = (W - total) / 2;
  const word = (ls: [string, string][]) => {
    for (const [l, c] of ls) {
      g.save();
      g.shadowColor = "rgba(0,0,0,0.35)";
      g.shadowOffsetY = 4;
      const tg = g.createLinearGradient(0, y, 0, y + th);
      tg.addColorStop(0, "#fffdf5");
      tg.addColorStop(1, "#efe6cc");
      g.fillStyle = tg;
      roundRect(g, x, y, tile, th, 12);
      g.fill();
      g.restore();
      g.fillStyle = c;
      g.font = `900 58px ${font}`;
      g.fillText(l, x + tile / 2, y + th / 2 + 2);
      x += tile + gap;
    }
    x += wordGap - gap;
  };
  word(LETTERS);
  word(UZAY);
  g.fillStyle = "#ffc107";
  g.font = `900 70px ${font}`;
  g.textAlign = "left";
  g.fillText("OKEY", x, y + th / 2 + 2);
  g.textAlign = "center";
}

/** Profil kartını çizer. */
export async function drawProfileCard(d: ProfileCardData): Promise<HTMLCanvasElement> {
  const font = getComputedStyle(document.body).fontFamily || "sans-serif";
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const tier = rateTier(d.rate).tier;
  // Zemin: koyu yeşil, altın çerçeve (Kök değeri kartıyla aynı)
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
  drawLogo(g, 70, font);

  // Fotoğraf: 2:3 dikdörtgen (yoksa seviye renginde baş harf)
  const pw = 400, ph = 600, px = (W - pw) / 2, py = 210;
  g.save();
  g.shadowColor = "rgba(0,0,0,0.45)";
  g.shadowOffsetY = 8;
  g.shadowBlur = 18;
  roundRect(g, px, py, pw, ph, 28);
  g.fillStyle = tier.color;
  g.fill();
  g.restore();
  const img = d.photo ? await loadImage(d.photo) : null;
  g.save();
  roundRect(g, px, py, pw, ph, 28);
  g.clip();
  if (img) {
    const s = Math.max(pw / img.width, ph / img.height);
    const iw = img.width * s, ih = img.height * s;
    g.drawImage(img, px + (pw - iw) / 2, py + (ph - ih) / 2, iw, ih);
  } else {
    g.fillStyle = tier.table === "carli" ? "#3b2500" : "#fff";
    g.font = `800 260px ${font}`;
    g.fillText(([...d.name.trim()][0] ?? "?").toLocaleUpperCase(), W / 2, py + ph / 2);
  }
  g.restore();
  roundRect(g, px, py, pw, ph, 28);
  g.lineWidth = 8;
  g.strokeStyle = tier.color;
  g.stroke();
  // Seviye rozeti: fotoğrafın alt kenarında
  const badge = `${d.tierLabel} %${d.rate}`;
  g.font = `800 44px ${font}`;
  const bw = g.measureText(badge).width + 60, bh = 70;
  roundRect(g, (W - bw) / 2, py + ph - bh / 2, bw, bh, 35);
  g.fillStyle = tier.color;
  g.fill();
  g.fillStyle = tier.table === "usta" ? "#fff" : "#111";
  g.fillText(badge, W / 2, py + ph + 2);

  // Ad
  let y = py + ph + 95;
  g.fillStyle = "#fff";
  fit(g, d.name, 800, 68, W - 160, font);
  g.fillText(d.name, W / 2, y);
  y += 80;
  // Bilgi satırları: iki sütun halinde kutucuklar
  const cols = 2, cw = 450, chh = 92, cg = 24;
  const rx = (W - cols * cw - (cols - 1) * cg) / 2;
  d.rows.forEach(([label, val], i) => {
    const bx = rx + (i % cols) * (cw + cg), by = y + Math.floor(i / cols) * (chh + 16);
    roundRect(g, bx, by, cw, chh, 18);
    g.fillStyle = "rgba(255,255,255,0.12)";
    g.fill();
    g.fillStyle = "rgba(255,255,255,0.75)";
    fit(g, label, 600, 28, cw - 30, font);
    g.fillText(label, bx + cw / 2, by + 28);
    g.fillStyle = "#ffd54f";
    fit(g, val, 800, 36, cw - 30, font);
    g.fillText(val, bx + cw / 2, by + 64);
  });
  // Alt yazı: oyunun adresi
  g.fillStyle = "#fff";
  fit(g, d.invite, 600, 34, W - 120, font);
  g.fillText(d.invite, W / 2, H - 120);
  g.fillStyle = "#ffc107";
  fit(g, d.footer, 800, 40, W - 120, font);
  g.fillText(d.footer, W / 2, H - 70);
  return c;
}

/** Profil kartını paylaşır: resim + davet yazısı ve oyunun adresi. */
export async function shareProfileCard(d: ProfileCardData, text: string, dialogTitle: string) {
  const canvas = await drawProfileCard(d);
  return shareCanvas(canvas, "word-uzay-okey-profil.png", text, dialogTitle);
}
