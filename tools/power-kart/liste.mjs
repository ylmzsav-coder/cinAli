/**
 * Liste kartını (başlık + kelime satırları + "Nasıl hesaplanır?") baştan çizer; listeden kelime çıkınca/eklenince kullanılır.
 *   node tools/power-kart/liste.mjs kart.json cikti.jpg
 * kart.json: { baslik: ["KALEM", "8'İ"], alt: "Kırtasiyeden sekiz ürün", sol: "✏️", sag: "📚", ornek: "KALEM", kelimeler: [["KALEM","✏️"], …] }
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { html as nasil, indirge, SAYI } from "./nasil.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");

const [, , girdi, cikti] = process.argv;
const k = JSON.parse(readFileSync(girdi, "utf8"));
const say = (w) => [...w].reduce((s, c) => s + (c === " " ? 0 : SAYI[c]), 0), kok = (n) => 1 + ((n - 1) % 9);
const KOK = kok(say(k.kelimeler[0][0]));
for (const [w] of k.kelimeler) if (kok(say(w)) !== KOK) throw new Error(`${w}: kök değeri ${kok(say(w))}, ${KOK} değil`);
const n = k.kelimeler.length, adim = Math.min(127, 762 / n), h = adim - (n < 8 ? 12 : 6), t = Math.min(n < 8 ? 58 : 46, h * 0.6);
let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
const yildiz = Array.from({ length: 70 }, () => `<circle cx="${r() * 1080}" cy="${r() * 1350}" r="${0.6 + r() * 2}" fill="#e8c98a" opacity="${0.25 + r() * 0.5}"/>`).join("");
const satir = ([w, e], i) => `<div class="r" style="top:${286 + i * adim}px"><i class="n">${i + 1}</i><i class="e">${e}</i>${[...w].map((c) => c === " " ? `<i style="width:14px"></i>` : `<i class="t">${c}<b>${SAYI[c]}</b></i>`).join("")}
  <span class="q">= ${indirge(say(w)).replace(/<\/?b>/g, "").replace(/\+/g, " + ").replace(/(= )?\d$/, (m) => (say(w) > 9 ? "= " : m))}</span><i class="k">${KOK}</i></div>`;
const govde = `<style>.a,.r{position:absolute}.r i,.k,.n{font-style:normal}
.fon{inset:0;background:radial-gradient(ellipse 620px 330px at 50% 0,#a9849b 0,#a9849b00 100%),radial-gradient(ellipse 640px 760px at 50% 32%,#7a5cb4 0,#5a3f93 45%,#2a1a5a 100%)}
.fon::after{content:"";position:absolute;inset:0;background:linear-gradient(transparent 60%,#170c3088)}
.logo{left:265px;top:34px;width:550px;height:74px;border-radius:14px;background:linear-gradient(#7ccf52,#3f9f28 50%,#2f8a1c);border:4px solid #1f6a12;box-shadow:0 5px 0 #17500d,inset 0 3px 0 #ffffff55;color:#ff9800;text-shadow:0 2px 2px #0008;font-size:36px;line-height:64px;display:flex}
.logo b{width:86px;text-align:center;border-right:2px solid #ffffff44}.logo span{flex:1;text-align:center}
h1{left:0;width:1080px;text-align:center;top:124px;font-size:88px;font-weight:900;letter-spacing:3px;line-height:104px;white-space:nowrap;color:#fffbe6;text-shadow:0 5px 0 #1d1350,0 0 24px #7fa8ff}h1 b{color:#ffb300;text-shadow:0 5px 0 #a35c00,0 0 26px #ffb30088}
.sub{left:0;width:1080px;text-align:center;top:232px;font-size:29px;color:#fff3c4;font-weight:700}.sub b{color:#ffd54f}
.em{top:112px;font-size:84px;width:110px;text-align:center;filter:drop-shadow(0 0 12px #7fd4ffaa)}
.r{left:70px;width:940px;height:${h}px;border:2px solid #cfc6ec;border-radius:16px;background:linear-gradient(90deg,#ffffff24,#ffffff0c 50%,#ffffff1c);box-shadow:0 0 12px #7fa8ff44;display:flex;align-items:center;padding:0 16px;color:#fff}
.n{width:${t * 0.7}px;height:${t * 0.7}px;border-radius:50%;background:#d9ccf5;color:#2a1a5a;font-size:${t * 0.4}px;line-height:${t * 0.7}px;text-align:center}
.e{width:${t * 1.55}px;text-align:center;font-size:${t * 0.8}px}
.t{position:relative;width:${t * 0.9}px;height:${t}px;margin-right:${t * 0.13}px;border-radius:7px;background:linear-gradient(#fffdf5,#efe6cd);box-shadow:0 4px 0 #b9a878;color:#1b1b1b;font-size:${t * 0.66}px;line-height:${t * 0.96}px;text-align:center}
.t b{position:absolute;right:${-t * 0.16}px;bottom:${-t * 0.16}px;width:${t * 0.48}px;height:${t * 0.48}px;border-radius:50%;background:#e53935;border:2px solid #fff;color:#fff;font:800 ${t * 0.28}px/${t * 0.48 - 4}px Inter}
.q{margin-left:auto;margin-right:9px;font-size:${t * 0.58}px;text-shadow:0 2px 2px #0006}
.k{width:${t * 0.9}px;height:${t * 0.9}px;border-radius:50%;background:radial-gradient(circle at 40% 30%,#ff6b60,#d32f2f 65%);font-size:${t * 0.55}px;line-height:${t * 0.9}px;text-align:center;box-shadow:0 2px 6px #0006}
.dip{left:0;width:1080px;text-align:center;top:1309px;font-size:21px;font-weight:700;color:#d6cdea}</style>
<div class="a fon"></div><svg class="a" style="left:0;top:0" width="1080" height="1350">${yildiz}</svg>
<div class="a logo"><b>√</b><span>KELİMELERİN GÜCÜ</span></div><div class="a em" style="left:32px">${k.sol}</div><div class="a em" style="left:937px">${k.sag}</div>
<h1 class="a">${k.baslik[0]} <b>${k.baslik[1]}</b></h1><div class="a sub">${k.alt}, hepsinin kök değeri <b>${KOK}</b></div>
${k.kelimeler.map(satir).join("")}<div class="a dip">Kelimelerin Gücü sayfası · Word Uzay Okey · Yılmaz Savaş</div>`;
const kutu = nasil({ w: k.ornek, panel: 1, y0: 1075, y1: 1294, x0: 70, x1: 1010 }, "");
const b = await chromium.launch();
const g = await b.newPage({ viewport: { width: 1080, height: 1350 } });
await g.setContent(kutu.replace("</style>", "</style>" + govde));
await g.evaluate(() => document.fonts.ready);
await g.screenshot({ path: cikti, type: "jpeg", quality: 93 });
await b.close();
