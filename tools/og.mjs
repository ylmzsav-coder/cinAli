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
const planet = `<svg class="planet" viewBox="0 0 100 100"><ellipse cx="50" cy="54" rx="46" ry="13" fill="none" stroke="#ffb74d" stroke-width="7" transform="rotate(-18 50 54)"/><circle cx="50" cy="50" r="27" fill="#7e57c2"/><circle cx="42" cy="42" r="8" fill="#b39ddb" opacity="0.7"/><path d="M6 64 A 46 13 -18 0 0 94 38" fill="none" stroke="#ffcc80" stroke-width="7"/></svg>`;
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
.planet{width:84px;height:84px}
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
