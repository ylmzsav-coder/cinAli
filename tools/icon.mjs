/**
 * Uygulama simgesi (özgün çizim): "Uzay Okey" — gece mavisi uzay zemini, yıldız noktaları; en üstte
 * ıstakadaki gibi Dünya, Ay ve Güneş taşları (resmin altında adı), altında renkli harf taşlarında UZAY
 * (U kırmızı, Z mavi, A turuncu, Y yeşil), en altta altın renkli OKEY. Web simgeleri, public/icon.svg ve Android mipmap'leri üretir.
 * Yazı tipi (Fredoka) yalnızca üretim sırasında Google Fonts'tan yüklenir; çıktılar resimdir.
 * Kullanım: npx tsx tools/icon.mjs
 */
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright"); // önceden kurulu tarayıcı
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SymArt } from "../src/uzay/art.tsx";

// Taş çizimleri oyundaki Uzay taşlarıyla aynı (src/uzay/art.tsx); ad ıstakadaki gibi altında
const art = (sym) => renderToStaticMarkup(createElement(SymArt, { sym }));
const TILES = [["world", "WORLD"], ["moon", "AY"], ["sun", "GÜNEŞ"]];
// Yıldız noktaları (sabit desen)
const STARS = Array.from({ length: 26 }, (_, i) => `<i style="left:${(i * 37) % 100}%;top:${(i * 53) % 100}%;opacity:${0.4 + (i % 6) / 10}"></i>`).join("");
const SKY = "radial-gradient(circle at 30% 20%,#2b3a8f,#121845 55%,#05071a)";

// 300x300 tasarım; shape: "rounded" | "square" | "circle"; layers: "all" | "bg" | "fg"; scale: içerik ölçeği
function html(size, { shape = "rounded", layers = "all", scale = 1 } = {}) {
  const bg = layers !== "fg", fg = layers !== "bg";
  const radius = shape === "rounded" ? "66px" : shape === "circle" ? "50%" : "0";
  return `<html><head><link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@600;700&display=block" rel="stylesheet">
<style>
html,body{margin:0;background:transparent}
.icon{position:relative;width:300px;height:300px;border-radius:${radius};overflow:hidden;${bg ? `background:${SKY}` : ""};transform:scale(${size / 300});transform-origin:0 0}
.sky i{position:absolute;width:3px;height:3px;border-radius:50%;background:#fff}
.c{position:absolute;inset:0;transform:scale(${scale});transform-origin:50% 50%}
.letters{position:absolute;top:128px;left:0;right:0;display:flex;justify-content:center;gap:8px}
.lt{width:56px;height:70px;border-radius:10px;background:linear-gradient(#fffaf0,#efe3c4);box-shadow:0 4px 0 #b59a5e;display:flex;align-items:center;justify-content:center;font:700 46px Fredoka,sans-serif}
.lt:nth-child(1){color:#c62828}.lt:nth-child(2){color:#1565c0}.lt:nth-child(3){color:#ef8f00}.lt:nth-child(4){color:#2e7d32}
.row{position:absolute;top:22px;left:0;right:0;display:flex;justify-content:center;gap:9px}
.t{width:70px;height:88px;box-sizing:border-box;border-radius:11px;border:2px solid #3d4a8c;background:linear-gradient(#1b2350,#0b0f2a);box-shadow:0 3px 0 #050716;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:5px 2px 4px}
.t .a{width:56px;height:56px}.t .a svg{width:100%;height:100%}
.t b{font:700 13px Fredoka,sans-serif;color:#fff;letter-spacing:.03em;line-height:1}
.okey{position:absolute;bottom:22px;left:0;right:0;text-align:center;font:700 60px Fredoka,sans-serif;letter-spacing:.12em;padding-left:.12em;color:#ffc94d;text-shadow:0 4px 0 #7a4a00}
</style></head><body><div class="icon">${bg ? `<div class="sky">${STARS}</div>` : ""}${fg ? `<div class="c"><div class="letters"><span class="lt">U</span><span class="lt">Z</span><span class="lt">A</span><span class="lt">Y</span></div>
<div class="row">${TILES.map(([k, n]) => `<div class="t"><div class="a">${art(k)}</div><b>${n}</b></div>`).join("")}</div><div class="okey">OKEY</div></div>` : ""}</div></body></html>`;
}

const browser = await chromium.launch();
const page = await browser.newPage();
async function png(size, out, opts) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(html(size, opts), { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: out, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}
await png(192, "public/icon-192.png");
await png(512, "public/icon-512.png");
// public/icon.svg: tarayıcı sekmesi simgesi (512 piksellik resim gömülü; yazı tipi gerektirmez)
writeFileSync("public/icon.svg", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><image width="512" height="512" href="data:image/png;base64,${readFileSync("public/icon-512.png").toString("base64")}"/></svg>\n`);
const RES = "android/app/src/main/res";
for (const [d, s] of Object.entries({ ldpi: 36, mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 })) {
  mkdirSync(`${RES}/mipmap-${d}`, { recursive: true });
  await png(s, `${RES}/mipmap-${d}/ic_launcher.png`);
  await png(s, `${RES}/mipmap-${d}/ic_launcher_round.png`, { shape: "circle", scale: 0.86 });
  // Uyarlanabilir simge: ön katman (taşlar, gezegenler, yazı) ve arka katman (uzay zemini)
  await png(s, `${RES}/mipmap-${d}/ic_launcher_foreground.png`, { shape: "square", layers: "fg", scale: 0.86 });
  await png(s, `${RES}/mipmap-${d}/ic_launcher_background.png`, { shape: "square", layers: "bg" });
}
await browser.close();
console.log("simgeler üretildi");
