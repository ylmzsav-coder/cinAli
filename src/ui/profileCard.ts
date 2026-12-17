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

/**
 * İki satırlık logo (Akış'taki gibi): üstte renkli taşlarda "WORD UZAY", altta büyük, aralıklı altın sarısı "OKEY".
 * Yüksekliği STACKED_LOGO_H.
 */
const STACKED_LOGO_H = 240;
function drawStackedLogo(g: CanvasRenderingContext2D, y: number, font: string) {
  const tile = 88, th = 106, gap = 10, wordGap = 30;
  const total = 8 * tile + 6 * gap + wordGap;
  let x = (W - total) / 2;
  const word = (ls: [string, string][]) => {
    for (const [l, c] of ls) {
      g.save();
      g.shadowColor = "rgba(0,0,0,0.35)";
      g.shadowOffsetY = 5;
      const tg = g.createLinearGradient(0, y, 0, y + th);
      tg.addColorStop(0, "#fffdf5");
      tg.addColorStop(1, "#efe6cc");
      g.fillStyle = tg;
      roundRect(g, x, y, tile, th, 14);
      g.fill();
      g.restore();
      g.fillStyle = c;
      g.font = `900 64px ${font}`;
      g.fillText(l, x + tile / 2, y + th / 2 + 2);
      x += tile + gap;
    }
    x += wordGap - gap;
  };
  word(LETTERS);
  word(UZAY);
  // OKEY: harfler aralıklı, altın sarısı, gölgeli
  const oy = y + th + 70;
  g.font = `900 120px ${font}`;
  const spacing = 34;
  const letters = [..."OKEY"];
  const widths = letters.map((l) => g.measureText(l).width);
  let ox = (W - (widths.reduce((a, b) => a + b, 0) + spacing * (letters.length - 1))) / 2;
  const gold = g.createLinearGradient(0, oy - 55, 0, oy + 55);
  gold.addColorStop(0, "#ffd54f");
  gold.addColorStop(1, "#f5a623");
  g.save();
  g.shadowColor = "rgba(0,0,0,0.45)";
  g.shadowOffsetY = 6;
  g.shadowBlur = 6;
  g.fillStyle = gold;
  g.textAlign = "left";
  letters.forEach((l, i) => { g.fillText(l, ox, oy); ox += widths[i] + spacing; });
  g.restore();
  g.textAlign = "center";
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

/** Başarı tablosu kartı (profildeki özet ekranı): oran halkası, seviye, çip, galibiyet / yenilgi, oynanan oyun. */
export interface StatsCardData {
  name: string;
  photo: string | null;
  rate: number;
  tierLabel: string;
  /** "Başarı oranı" */
  rateTitle: string;
  /** "2 oyunda 1 galibiyet" */
  games: string;
  /** Bir üst seviyeye ne kadar kaldığı */
  hint: string;
  chipsLabel: string;
  chips: string;
  winsLabel: string;
  wins: number;
  lossesLabel: string;
  losses: number;
  playedLabel: string;
  played: number;
  footer: string;
}

const SH = 1550;

/** Metni genişliğe göre satırlara böler. */
function lines(g: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = [];
  let cur = "";
  for (const w of text.split(" ")) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && g.measureText(next).width > max) { out.push(cur); cur = w; } else cur = next;
  }
  if (cur) out.push(cur);
  return out;
}

/** Başarı tablosunu resim olarak çizer (Akış'ta "Kart paylaş"). */
export async function drawStatsCard(d: StatsCardData): Promise<HTMLCanvasElement> {
  const font = getComputedStyle(document.body).fontFamily || "sans-serif";
  const c = document.createElement("canvas");
  c.width = W;
  c.height = SH;
  const g = c.getContext("2d")!;
  const tier = rateTier(d.rate).tier;
  const bg = g.createLinearGradient(0, 0, 0, SH);
  bg.addColorStop(0, "#1b6b43");
  bg.addColorStop(1, "#0b3d24");
  g.fillStyle = bg;
  g.fillRect(0, 0, W, SH);
  roundRect(g, 24, 24, W - 48, SH - 48, 36);
  g.lineWidth = 5;
  g.strokeStyle = "rgba(255, 193, 7, 0.7)";
  g.stroke();
  g.textAlign = "center";
  g.textBaseline = "middle";
  drawStackedLogo(g, 56, font);

  // Fotoğraf (yuvarlak) ve ad (logonun altında)
  const L = STACKED_LOGO_H - 130;
  const pr = 70, pcx = W / 2, pcy = 260 + L;
  g.save();
  g.beginPath();
  g.arc(pcx, pcy, pr, 0, Math.PI * 2);
  g.fillStyle = tier.color;
  g.fill();
  g.clip();
  const img = d.photo ? await loadImage(d.photo) : null;
  if (img) {
    const s = Math.max((2 * pr) / img.width, (2 * pr) / img.height);
    g.drawImage(img, pcx - (img.width * s) / 2, pcy - (img.height * s) / 2, img.width * s, img.height * s);
  } else {
    g.fillStyle = "#fff";
    g.font = `800 90px ${font}`;
    g.fillText(([...d.name.trim()][0] ?? "?").toLocaleUpperCase(), pcx, pcy + 4);
  }
  g.restore();
  g.beginPath();
  g.arc(pcx, pcy, pr, 0, Math.PI * 2);
  g.lineWidth = 6;
  g.strokeStyle = "#fff";
  g.stroke();
  g.fillStyle = "#fff";
  fit(g, d.name, 800, 56, W - 200, font);
  g.fillText(d.name, W / 2, pcy + pr + 50);

  // Başarı oranı kutusu (koyu, seviye renginde çerçeve)
  const bx = 70, by = 420 + L, bw = W - 140, bh = 490;
  roundRect(g, bx, by, bw, bh, 28);
  g.fillStyle = "#10241a";
  g.fill();
  g.lineWidth = 6;
  g.strokeStyle = tier.color;
  g.stroke();
  g.fillStyle = "#fff";
  g.font = `800 40px ${font}`;
  g.fillText(d.rateTitle, W / 2, by + 50);
  // Halka
  const rr = 95, rcx = W / 2, rcy = by + 175;
  g.lineWidth = 22;
  g.lineCap = "round";
  g.beginPath();
  g.arc(rcx, rcy, rr, 0, Math.PI * 2);
  g.strokeStyle = "rgba(255,255,255,0.22)";
  g.stroke();
  const p = Math.max(0, Math.min(100, d.rate)) / 100;
  if (p > 0) {
    g.beginPath();
    g.arc(rcx, rcy, rr, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2);
    g.strokeStyle = tier.color;
    g.stroke();
  }
  g.lineCap = "butt";
  g.fillStyle = tier.color;
  g.font = `900 64px ${font}`;
  g.fillText(`%${d.rate}`, rcx, rcy + 2);
  g.font = `800 46px ${font}`;
  g.fillText(d.tierLabel, W / 2, by + 322);
  g.fillStyle = "#fff";
  g.font = `500 36px ${font}`;
  g.fillText(d.games, W / 2, by + 378);
  g.font = `700 28px ${font}`;
  const hint = lines(g, d.hint, bw - 60).slice(0, 2);
  hint.forEach((ln, i) => g.fillText(ln, W / 2, by + 442 + i * 34 - (hint.length - 1) * 17));

  // Toplam kazanılan çip
  let y = by + bh + 30;
  roundRect(g, bx, y, bw, 100, 22);
  g.fillStyle = "rgba(255,255,255,0.14)";
  g.fill();
  g.textAlign = "left";
  g.fillStyle = "#fff";
  g.font = `700 38px ${font}`;
  g.fillText(d.chipsLabel, bx + 30, y + 50);
  g.textAlign = "right";
  g.fillStyle = "#ffc107";
  g.font = `900 52px ${font}`;
  g.fillText(d.chips, bx + bw - 30, y + 52);
  g.textAlign = "center";

  // Galibiyet / Yenilgi
  y += 125;
  const half = (bw - 24) / 2;
  ([[d.winsLabel, d.wins], [d.lossesLabel, d.losses]] as [string, number][]).forEach(([label, val], i) => {
    const x = bx + i * (half + 24);
    roundRect(g, x, y, half, 130, 22);
    g.fillStyle = "rgba(0,0,0,0.22)";
    g.fill();
    g.fillStyle = "#fff";
    g.font = `700 34px ${font}`;
    g.fillText(label, x + half / 2, y + 38);
    g.fillStyle = "#ffc107";
    g.font = `900 56px ${font}`;
    g.fillText(val.toLocaleString(), x + half / 2, y + 92);
  });

  // Oynanan oyun: yeşil / kırmızı çubuk
  y += 155;
  roundRect(g, bx, y, bw, 120, 22);
  g.fillStyle = "rgba(0,0,0,0.22)";
  g.fill();
  g.textAlign = "left";
  g.fillStyle = "#fff";
  g.font = `800 36px ${font}`;
  g.fillText(d.playedLabel, bx + 30, y + 34);
  g.textAlign = "right";
  g.fillStyle = "#ffc107";
  g.font = `900 44px ${font}`;
  g.fillText(d.played.toLocaleString(), bx + bw - 30, y + 34);
  g.textAlign = "center";
  const barX = bx + 30, barY = y + 66, barW = bw - 60, barH = 38;
  const total = d.wins + d.losses;
  g.save();
  roundRect(g, barX, barY, barW, barH, barH / 2);
  g.clip();
  g.fillStyle = "rgba(255,255,255,0.2)";
  g.fillRect(barX, barY, barW, barH);
  if (total > 0) {
    const ww = (barW * d.wins) / total;
    g.fillStyle = "#2e9e57";
    g.fillRect(barX, barY, ww, barH);
    g.fillStyle = "#d04437";
    g.fillRect(barX + ww, barY, barW - ww, barH);
    g.fillStyle = "#fff";
    g.font = `800 28px ${font}`;
    if (d.wins) g.fillText(String(d.wins), barX + ww / 2, barY + barH / 2 + 1);
    if (d.losses) g.fillText(String(d.losses), barX + ww + (barW - ww) / 2, barY + barH / 2 + 1);
  }
  g.restore();

  // Alt yazı: oyunun adresi
  g.fillStyle = "#ffc107";
  fit(g, d.footer, 800, 40, W - 120, font);
  g.fillText(d.footer, W / 2, SH - 62);
  return c;
}
