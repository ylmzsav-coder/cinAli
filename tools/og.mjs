/**
 * Paylaşım önizleme resmi (Facebook, WhatsApp): public/og.png, 1200×630. Özgün çizim: uygulama simgesi,
 * oyunun adı ve oyunların küçük simgeleri (kullanıcının isteği, Aralık 2026: yalnızca oyunlar; Kök Değeri yazısı yok).
 * Yazı tipi (Roboto) yalnızca üretim sırasında Google Fonts'tan yüklenir; çıktı resimdir.
 * Kullanım: node tools/og.mjs [çıktı.png]
 */
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright"); // önceden kurulu tarayıcı
import { readFileSync } from "node:fs";

const out = process.argv[2] || "public/og.png";
const icon = `data:image/png;base64,${readFileSync("public/icon-512.png").toString("base64")}`;
const COLORS = ["#c62828", "#1565c0", "#e09100", "#2e7d32"];
const tile = (c, col) => `<span class="t"><b style="color:${col}">${c}</b></span>`;
const pip = (x, y) => `<circle cx="${x}" cy="${y}" r="9" fill="#222"/>`;
const die = (pips, rot) => `<svg class="die" viewBox="0 0 100 100" style="transform:rotate(${rot}deg)"><rect x="4" y="4" width="92" height="92" rx="18" fill="#fffdf5" stroke="#cbbf9e" stroke-width="4"/>${pips.map(([x, y]) => pip(x, y)).join("")}</svg>`;
// Dünya: oyundaki Uzay taşının çizimi (src/uzay/art.tsx, "world")
const planet = `<svg class="planet" viewBox="8 8 84 84"><defs><radialGradient id="w" cx="35%" cy="32%" r="75%"><stop offset="0%" stop-color="#8fd3ff"/><stop offset="55%" stop-color="#2f7fd8"/><stop offset="100%" stop-color="#0d3b7a"/></radialGradient><clipPath id="c"><circle cx="50" cy="50" r="34"/></clipPath></defs>
<circle cx="50" cy="50" r="34" fill="url(#w)"/><g clip-path="url(#c)">
<path d="M26 30 C 34 22, 46 26, 44 34 C 42 40, 50 42, 48 50 C 46 58, 36 56, 32 48 C 28 42, 20 40, 26 30 Z" fill="#43a047"/>
<path d="M56 26 C 66 24, 76 32, 72 38 C 68 42, 60 38, 58 34 Z" fill="#4caf50"/>
<path d="M58 52 C 66 48, 78 54, 76 64 C 74 74, 62 80, 56 72 C 52 66, 52 56, 58 52 Z" fill="#388e3c"/>
<path d="M30 66 C 34 64, 40 68, 38 74 C 34 78, 28 74, 30 66 Z" fill="#7cb342"/>
<path d="M18 46 C 30 42, 40 48, 52 44" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity="0.75"/>
<path d="M50 62 C 60 58, 70 62, 84 58" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round" opacity="0.7"/></g>
<circle cx="50" cy="50" r="34" fill="none" stroke="#0004" stroke-width="1.5"/><ellipse cx="38" cy="33" rx="9" ry="5" fill="#fff" opacity="0.28" transform="rotate(-30 38 33)"/></svg>`;
const html = `<html><head><link href="https://fonts.googleapis.com/css2?family=Roboto:wght@500;800;900&display=block" rel="stylesheet">
<style>
html,body{margin:0}
.og{width:1200px;height:630px;box-sizing:border-box;display:flex;align-items:center;gap:56px;padding:0 64px;
  background:radial-gradient(ellipse at 30% 40%,#1f7a4d,#0f5132 55%,#0a3d26);font-family:Roboto,sans-serif;color:#fff;
  border:10px solid #f9a825}
img{width:300px;height:300px;border-radius:56px;box-shadow:0 12px 30px rgba(0,0,0,.45)}
h1{margin:0;font:900 76px Roboto;color:#ffb300;line-height:1.05}
h2{margin:12px 0 30px;font:800 48px Roboto;line-height:1.15}
p{margin:30px 0 0;font:500 30px Roboto;white-space:nowrap;color:#e8f5e9}
.row{display:flex;align-items:center;gap:26px}
.g{display:flex;align-items:center;gap:6px}
.t{width:50px;height:62px;border-radius:9px;background:linear-gradient(#fffdf5,#efe6cc);box-shadow:0 4px 0 rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center}
.t b{font:900 36px Roboto}
.card{width:52px;height:72px;border-radius:8px;background:#fff;box-shadow:0 4px 8px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;font:900 30px Roboto;color:#111}
.card.red{color:#d32f2f;transform:rotate(-9deg)} .card.blk{transform:rotate(9deg)}
.die{width:56px;height:56px;filter:drop-shadow(0 4px 4px rgba(0,0,0,.35))}
.planet{width:74px;height:74px;filter:drop-shadow(0 4px 6px rgba(0,0,0,.4))}
</style></head><body><div class="og"><img src="${icon}"><div>
<h1>Word Uzay Okey</h1><h2>7 oyun bir arada</h2>
<div class="row">
  <span class="g"><span class="card red">A♥</span><span class="card blk">9♣</span></span>
  <span class="g">${die([[30, 30], [50, 50], [70, 70]], -10)}${die([[30, 30], [70, 30], [30, 70], [70, 70], [50, 50]], 12)}</span>
  <span class="g">${tile("1", COLORS[0])}${tile("0", "#222")}${tile("1", COLORS[1])}</span>
  <span class="g">${tile("W", COLORS[0])}${tile("O", COLORS[1])}</span>
  ${planet}
</div>
<p>Ücretsiz sohbet · Pişti · Tavla · Okey · 101</p></div></div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html, { waitUntil: "networkidle" });
await page.screenshot({ path: out, clip: { x: 0, y: 0, width: 1200, height: 630 } });
await browser.close();
console.log(out);
