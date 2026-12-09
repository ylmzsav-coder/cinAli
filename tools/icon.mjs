/**
 * Uygulama simgesi (özgün çizim): "Uzay Okey" — gece mavisi uzay zemini, yıldız noktaları; üstte renkli
 * harf taşlarında UZAY (U kırmızı, Z mavi, A turuncu, Y yeşil), ortada Ay, Yıldız ve Dünya (Uzay oyunundaki
 * taş çizimleri), altta altın renkli OKEY. Web simgeleri, public/icon.svg ve Android mipmap'leri üretir.
 * Yazı tipi (Fredoka) yalnızca üretim sırasında Google Fonts'tan yüklenir; çıktılar resimdir.
 * Kullanım: node tools/icon.mjs
 */
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright"); // önceden kurulu tarayıcı
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const MOON = "<svg viewBox=\"0 0 100 100\" aria-hidden=\"true\"><defs><radialGradient id=\"uz-moon\" cx=\"35%\" cy=\"32%\" r=\"75%\"><stop offset=\"0%\" stop-color=\"#fbfaf2\"></stop><stop offset=\"55%\" stop-color=\"#d9d6c6\"></stop><stop offset=\"100%\" stop-color=\"#8d8a7a\"></stop></radialGradient><clipPath id=\"uz-c-moon\"><circle cx=\"50\" cy=\"50\" r=\"34\"></circle></clipPath></defs><circle cx=\"50\" cy=\"50\" r=\"34\" fill=\"url(#uz-moon)\"></circle><g clip-path=\"url(#uz-c-moon)\"><circle cx=\"40\" cy=\"40\" r=\"7\" fill=\"#bdb9a6\"></circle><circle cx=\"60\" cy=\"58\" r=\"9\" fill=\"#c4c0ad\"></circle><circle cx=\"36\" cy=\"64\" r=\"4\" fill=\"#bdb9a6\"></circle><circle cx=\"64\" cy=\"34\" r=\"3.5\" fill=\"#bdb9a6\"></circle><circle cx=\"52\" cy=\"44\" r=\"2.4\" fill=\"#c8c4b1\"></circle><circle cx=\"72\" cy=\"52\" r=\"2.8\" fill=\"#bdb9a6\"></circle></g><circle cx=\"50\" cy=\"50\" r=\"34\" fill=\"none\" stroke=\"#0004\" stroke-width=\"1.5\"></circle><ellipse cx=\"38\" cy=\"33\" rx=\"9\" ry=\"5\" fill=\"#fff\" opacity=\"0.28\" transform=\"rotate(-30 38 33)\"></ellipse></svg>";
const STAR = "<svg viewBox=\"0 0 100 100\" aria-hidden=\"true\"><defs><radialGradient id=\"uz-star\" cx=\"45%\" cy=\"40%\" r=\"60%\"><stop offset=\"0%\" stop-color=\"#fffde7\"></stop><stop offset=\"60%\" stop-color=\"#ffd600\"></stop><stop offset=\"100%\" stop-color=\"#ff9800\"></stop></radialGradient></defs><path d=\"M50 12 L60.6 37.8 L88 39.6 L66.8 57.2 L73.6 84 L50 69.2 L26.4 84 L33.2 57.2 L12 39.6 L39.4 37.8 Z\" fill=\"url(#uz-star)\" stroke=\"#f57f17\" stroke-width=\"2\" stroke-linejoin=\"round\"></path><path d=\"M44 36 L50 22 L52 34 Z\" fill=\"#fff\" opacity=\"0.5\"></path></svg>";
const WORLD = "<svg viewBox=\"0 0 100 100\" aria-hidden=\"true\"><defs><radialGradient id=\"uz-world\" cx=\"35%\" cy=\"32%\" r=\"75%\"><stop offset=\"0%\" stop-color=\"#8fd3ff\"></stop><stop offset=\"55%\" stop-color=\"#2f7fd8\"></stop><stop offset=\"100%\" stop-color=\"#0d3b7a\"></stop></radialGradient><clipPath id=\"uz-c-world\"><circle cx=\"50\" cy=\"50\" r=\"34\"></circle></clipPath></defs><circle cx=\"50\" cy=\"50\" r=\"34\" fill=\"url(#uz-world)\"></circle><g clip-path=\"url(#uz-c-world)\"><path d=\"M26 30 C 34 22, 46 26, 44 34 C 42 40, 50 42, 48 50 C 46 58, 36 56, 32 48 C 28 42, 20 40, 26 30 Z\" fill=\"#43a047\"></path><path d=\"M56 26 C 66 24, 76 32, 72 38 C 68 42, 60 38, 58 34 Z\" fill=\"#4caf50\"></path><path d=\"M58 52 C 66 48, 78 54, 76 64 C 74 74, 62 80, 56 72 C 52 66, 52 56, 58 52 Z\" fill=\"#388e3c\"></path><path d=\"M30 66 C 34 64, 40 68, 38 74 C 34 78, 28 74, 30 66 Z\" fill=\"#7cb342\"></path><path d=\"M18 46 C 30 42, 40 48, 52 44\" stroke=\"#fff\" stroke-width=\"3\" fill=\"none\" stroke-linecap=\"round\" opacity=\"0.75\"></path><path d=\"M50 62 C 60 58, 70 62, 84 58\" stroke=\"#fff\" stroke-width=\"2.6\" fill=\"none\" stroke-linecap=\"round\" opacity=\"0.7\"></path></g><circle cx=\"50\" cy=\"50\" r=\"34\" fill=\"none\" stroke=\"#0004\" stroke-width=\"1.5\"></circle><ellipse cx=\"38\" cy=\"33\" rx=\"9\" ry=\"5\" fill=\"#fff\" opacity=\"0.28\" transform=\"rotate(-30 38 33)\"></ellipse></svg>";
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
.letters{position:absolute;top:40px;left:0;right:0;display:flex;justify-content:center;gap:8px}
.lt{width:56px;height:70px;border-radius:10px;background:linear-gradient(#fffaf0,#efe3c4);box-shadow:0 4px 0 #b59a5e;display:flex;align-items:center;justify-content:center;font:700 46px Fredoka,sans-serif}
.lt:nth-child(1){color:#c62828}.lt:nth-child(2){color:#1565c0}.lt:nth-child(3){color:#ef8f00}.lt:nth-child(4){color:#2e7d32}
.moonrow{position:absolute;top:126px;left:0;right:0;display:flex;justify-content:center;gap:14px}
.m{width:62px;height:62px}.m svg{width:100%;height:100%}
.okey{position:absolute;bottom:22px;left:0;right:0;text-align:center;font:700 60px Fredoka,sans-serif;letter-spacing:.12em;padding-left:.12em;color:#ffc94d;text-shadow:0 4px 0 #7a4a00}
</style></head><body><div class="icon">${bg ? `<div class="sky">${STARS}</div>` : ""}${fg ? `<div class="c"><div class="letters"><span class="lt">U</span><span class="lt">Z</span><span class="lt">A</span><span class="lt">Y</span></div>
<div class="moonrow"><div class="m">${MOON}</div><div class="m">${STAR}</div><div class="m">${WORLD}</div></div><div class="okey">OKEY</div></div>` : ""}</div></body></html>`;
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
