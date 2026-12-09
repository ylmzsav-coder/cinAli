/**
 * Uygulama simgesi (özgün çizim): "Uzay Word Okey" — açılış ekranının aynısı. Yeşil çuha zemin; üstte
 * renkli harf taşlarında UZAY (U kırmızı, Z mavi, A turuncu, Y yeşil), altında ince kırmızı yatay çizgi,
 * onun altında daha büyük taşlarda WORD
 * (W kırmızı, O mavi, R turuncu, D yeşil), en altta olabildiğince büyük, turuncu OKEY.
 * Web simgeleri, public/icon.svg ve Android mipmap'leri üretir. Yazı tipi (Roboto) yalnızca üretim
 * sırasında Google Fonts'tan yüklenir; çıktılar resimdir.
 * Kullanım: node tools/icon.mjs
 */
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright"); // önceden kurulu tarayıcı
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const FELT = "radial-gradient(ellipse at center,#1a6b45,#0f5132 55%,#0a3d26)";
const COLORS = ["#c62828", "#1565c0", "#e09100", "#2e7d32"];
const tiles = (word, cls) => word.split("").map((c, i) => `<span class="${cls}" style="color:${COLORS[i]}">${c}</span>`).join("");

// 300x300 tasarım; shape: "rounded" | "square" | "circle"; layers: "all" | "bg" | "fg"; scale: içerik ölçeği
function html(size, { shape = "rounded", layers = "all", scale = 1 } = {}) {
  const bg = layers !== "fg", fg = layers !== "bg";
  const radius = shape === "rounded" ? "66px" : shape === "circle" ? "50%" : "0";
  return `<html><head><link href="https://fonts.googleapis.com/css2?family=Roboto:wght@900&display=block" rel="stylesheet">
<style>
html,body{margin:0;background:transparent}
.icon{position:relative;width:300px;height:300px;border-radius:${radius};overflow:hidden;${bg ? `background:${FELT}` : ""};transform:scale(${size / 300});transform-origin:0 0}
.c{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;transform:scale(${scale});transform-origin:50% 50%}
.row{display:flex;justify-content:center}
.u{width:48px;height:58px;margin:0 4px;border-radius:9px;font:900 38px Roboto,sans-serif}
.w{width:58px;height:72px;margin:0 4px;border-radius:10px;font:900 48px Roboto,sans-serif}
.u,.w{display:flex;align-items:center;justify-content:center;background:linear-gradient(#fffaf0,#fbf3df);border:1px solid #c9b98f;box-shadow:0 4px 0 #8c7b52,0 6px 10px rgba(0,0,0,.35);box-sizing:border-box}
.uz{margin-bottom:0}
.line{width:250px;height:5px;margin:8px 0 6px;border-radius:3px;background:#d32f2f;box-shadow:0 1px 2px rgba(0,0,0,.35)}
.okey{margin-top:6px;font:900 84px Roboto,sans-serif;letter-spacing:.04em;padding-left:.04em;line-height:1;
  background:linear-gradient(#ffb74d,#f57c00 60%,#e65100);-webkit-background-clip:text;background-clip:text;color:transparent;
  filter:drop-shadow(0 3px 0 #7a3000) drop-shadow(0 4px 6px rgba(0,0,0,.45))}
</style></head><body><div class="icon">${fg ? `<div class="c"><div class="row uz">${tiles("UZAY", "u")}</div><div class="line"></div><div class="row">${tiles("WORD", "w")}</div><div class="okey">OKEY</div></div>` : ""}</div></body></html>`;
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
  // Uyarlanabilir simge: ön katman (taşlar ve yazı) ve arka katman (yeşil çuha)
  await png(s, `${RES}/mipmap-${d}/ic_launcher_foreground.png`, { shape: "square", layers: "fg", scale: 0.86 });
  await png(s, `${RES}/mipmap-${d}/ic_launcher_background.png`, { shape: "square", layers: "bg" });
}
await browser.close();
console.log("simgeler üretildi");
