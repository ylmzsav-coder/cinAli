/**
 * Paylaşım önizleme resmi (Facebook, WhatsApp): public/og.png, 1200×630. Özgün çizim: uygulama simgesi,
 * oyunun adı ve Kelimelerin Kök Değeri tanıtımı. Yazı tipi (Roboto) yalnızca üretim sırasında
 * Google Fonts'tan yüklenir; çıktı resimdir.
 * Kullanım: node tools/og.mjs
 */
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright"); // önceden kurulu tarayıcı
import { readFileSync } from "node:fs";

const icon = `data:image/png;base64,${readFileSync("public/icon-512.png").toString("base64")}`;
const COLORS = ["#c62828", "#1565c0", "#e09100", "#2e7d32"];
const tiles = (s) => [...s].map((c, i) => `<span class="t"><b style="color:${COLORS[i % 4]}">${c}</b></span>`).join("");
const html = `<html><head><link href="https://fonts.googleapis.com/css2?family=Roboto:wght@500;800;900&display=block" rel="stylesheet">
<style>
html,body{margin:0}
.og{width:1200px;height:630px;box-sizing:border-box;display:flex;align-items:center;gap:56px;padding:0 70px;
  background:radial-gradient(ellipse at 30% 40%,#1f7a4d,#0f5132 55%,#0a3d26);font-family:Roboto,sans-serif;color:#fff;
  border:10px solid #f9a825}
img{width:330px;height:330px;border-radius:60px;box-shadow:0 12px 30px rgba(0,0,0,.45)}
h1{margin:0;font:900 76px Roboto;color:#ffb300;line-height:1.05}
h2{margin:14px 0 26px;font:800 44px Roboto;line-height:1.15}
p{margin:22px 0 0;font:500 30px Roboto;white-space:nowrap;color:#e8f5e9}
.row{display:flex;gap:10px}
.t{width:66px;height:80px;border-radius:12px;background:linear-gradient(#fffdf5,#efe6cc);box-shadow:0 5px 0 rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center}
.t b{font:900 48px Roboto}
</style></head><body><div class="og"><img src="${icon}"><div>
<h1>Word Uzay Okey</h1><h2>Kelimelerin Kök Değeri</h2>
<div class="row">${tiles("ADIN")}</div>
<p>Adının kader sayısını öğren · harflerle okey oyna</p></div></div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html, { waitUntil: "networkidle" });
await page.screenshot({ path: "public/og.png", clip: { x: 0, y: 0, width: 1200, height: 630 } });
await browser.close();
console.log("public/og.png");
