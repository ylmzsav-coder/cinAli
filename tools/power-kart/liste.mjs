/**
 * Liste kartını (başlık + kelime satırları + "Nasıl hesaplanır?") baştan çizer; listeden kelime çıkınca/eklenince kullanılır.
 *   node tools/power-kart/liste.mjs kart.json cikti.jpg
 * kart.json: { baslik: ["KALEM", "8'İ"], alt: "Kırtasiyeden sekiz ürün", sol: "✏️", sag: "📚", ornek: "KALEM", kelimeler: [["KALEM","✏️"], …] }
 * İsteğe bağlı: hepsi ("ikisinin de"; yoksa "hepsinin"), dip: ["satır", …] (alttaki beyaz not; <b> kırmızı),
 *   kutu: 200 ("Nasıl hesaplanır?" kutusunun yüksekliği; küçülünce satırlar büyür), t: 64 (taş boyu; taşarsa uyarı verir),
 *   vurgu: "TELE" (kelimelerin baştaki ortak kısmı kırmızı taşla),
 *   ek: "css" (renk temasını tamamen değiştirmek için eklenen CSS, örn. sarı zemin / kırmızı yazı),
 *   sutun: 2 (satırlar iki sütunda; 19 kelimelik kartlar için),
 *   karisik: true (kelimelerin kök değeri farklı olabilir; her satır kendi kökünü gösterir, alt yazıya "hepsinin kök değeri" eklenmez),
 *   vurguSon: "ILMAZ" (kelimelerin sondaki ortak kısmı kırmızı taşla),
 *   renk: { ust, orta, dis, cizgi, sayi, ad } (üst ışık, orta, kenar, satır çizgisi, hesap, başlık rengi); satır numarası her zaman yeşil zemin, beyaz rakam.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { html as nasil, indirge, SAYI } from "./nasil.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");

const [, , girdi, cikti] = process.argv;
const k = JSON.parse(readFileSync(girdi, "utf8"));
const say = (w) => [...w].reduce((s, c) => s + (c === " " ? 0 : SAYI[c]), 0), kok = (n) => { while (n > 10) n = [...String(n)].reduce((a, b) => a + +b, 0); return n; };
const KOK = kok(say(k.kelimeler[0][0]));
for (const [w] of k.kelimeler) if (!k.karisik && kok(say(w)) !== KOK) throw new Error(`${w}: kök değeri ${kok(say(w))}, ${KOK} değil`);
const S2 = k.sutun === 2, n = S2 ? Math.ceil(k.kelimeler.length / 2) : k.kelimeler.length, dip = k.dip ?? [], dipH = dip.length ? dip.length * 32 + 24 : 0, dipB = dipH ? dipH + 18 : 0;
const adim = Math.min(k.kutu ? Math.min(170, (1294 - 286 - k.kutu - 40 - dipB) / n) : Math.min(127, (1008 - 27 - (n > 12 ? 156 : 219) - dipB) / n), k.t ? k.t * 1.75 + 12 : 999), h = adim - (n < 8 ? 12 : n > 12 ? 4 : 6);
const uzun = Math.max(...k.kelimeler.map(([w]) => [...w].length)), t = k.t ?? Math.min(n < 8 ? 58 : 46, h * (n > 12 ? 0.68 : 0.6), (S2 ? 400 : 870) / (1.03 * uzun + 8));
const son = 286 + n * adim, kutuH = k.kutu ?? Math.min(330, 1294 - son - 20 - dipB), pay = (1294 - son - kutuH - dipB) / (dipH ? 3 : 2);
const kutuY = n < 6 ? son + pay : 1294 - dipB - kutuH, dipY = n < 6 ? kutuY + kutuH + 18 + pay : 1294 - dipH;
const R = { ust: "#a9849b", orta: "#7a5cb4", dis: "#2a1a5a", cizgi: "#cfc6ec", no: "#d9ccf5", sayi: "#fff", ad: "#fffbe6", ...k.renk };
let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
const yildiz = Array.from({ length: 70 }, () => `<circle cx="${r() * 1080}" cy="${r() * 1350}" r="${0.6 + r() * 2}" fill="#e8c98a" opacity="${0.25 + r() * 0.5}"/>`).join("");
/** Satır sonu: "16 › 1 + 6 =" (sonuç kırmızı yuvarlakta); toplamı 10'u geçmeyenlerde harf sayıları: "3 + 1 + 2 + 1 =" (kullanıcının isteği, 01.01.2027). */
const sonuc = (w) => { const n = say(w); if (n <= 10) return [...w].filter((c) => c !== " ").map((c) => SAYI[c]).join(" + ") + " ="; return indirge(n).replace(/<\/?b>/g, "").replace(/\+/g, " + ").replace(/\d+$/, "").trim(); };
/** vurgu: kelimenin baştaki ortak kısmı kırmızı taş, beyaz harf (örn. "TELE"; TELGRAF'ta TEL). */
const ortak = (w) => { let j = 0; const v = k.vurgu ?? ""; while (j < v.length && w[j] === v[j]) j++; return j; };
const sonEk = (w, j) => !!k.vurguSon && w.endsWith(k.vurguSon) && j >= [...w].length - [...k.vurguSon].length;
const satir = ([w, e], i) => `<div class="r" style="top:${286 + (i % n) * adim}px${S2 ? `;width:${464}px;left:${70 + Math.floor(i / n) * 476}px;padding:0 8px` : ""}"><i class="n">${i + 1}</i><i class="e">${e}</i>${[...w].map((c, j) => c === " " ? `<i style="width:14px"></i>` : `<i class="t${j < ortak(w) || sonEk(w, j) ? " v" : ""}">${c}<b>${SAYI[c]}</b></i>`).join("")}
  <span class="q">= ${sonuc(w)}</span><i class="k"${kok(say(w)) > 9 ? ` style="font-size:${t * 0.48}px"` : ""}>${kok(say(w))}</i></div>`;
const govde = `<style>.a,.r{position:absolute}.r i,.k,.n{font-style:normal}
.fon{inset:0;background:radial-gradient(ellipse 620px 330px at 50% 0,${R.ust} 0,${R.ust}00 100%),radial-gradient(ellipse 760px 900px at 50% 28%,${R.orta} 0,${R.dis} 100%)}
.fon::after{content:"";position:absolute;inset:0;background:linear-gradient(transparent 55%,#0007)}
.logo{left:265px;top:34px;width:550px;height:74px;border-radius:14px;background:linear-gradient(#7ccf52,#3f9f28 50%,#2f8a1c);border:4px solid #1f6a12;box-shadow:0 5px 0 #17500d,inset 0 3px 0 #ffffff55;color:#ff9800;text-shadow:0 2px 2px #0008;font-size:36px;line-height:64px;display:flex}
.logo b{width:86px;text-align:center;border-right:2px solid #ffffff44}.logo span{flex:1;text-align:center}
h1{left:0;width:1080px;text-align:center;top:124px;font-size:88px;font-weight:900;letter-spacing:3px;line-height:104px;white-space:nowrap;color:${R.ad};text-shadow:0 5px 0 #1d1350,0 0 24px #7fa8ff}h1 b{color:#ffb300;text-shadow:0 5px 0 #a35c00,0 0 26px #ffb30088}
.sub{left:0;width:1080px;text-align:center;top:232px;font-size:29px;color:#fff3c4;font-weight:700}.sub b{color:#ffd54f}
.em{top:112px;font-size:84px;width:110px;text-align:center;filter:drop-shadow(0 0 12px #7fd4ffaa)}
.r{left:70px;width:940px;height:${h}px;border:2px solid ${R.cizgi};border-radius:16px;background:linear-gradient(90deg,#ffffff24,#ffffff0c 50%,#ffffff1c);box-shadow:0 0 12px #7fa8ff44;display:flex;align-items:center;padding:0 16px;color:#fff}
/* Satır numarası: yeşil zemin, beyaz rakam (bütün kartlar; kullanıcının isteği, 01.01.2027) */
.n{box-sizing:border-box;width:${t * 0.7}px;height:${t * 0.7}px;border-radius:50%;background:linear-gradient(#66c452,#26802a);border:2px solid #e8f5e9;color:#fff;font-weight:800;font-size:${t * 0.4}px;line-height:${t * 0.7 - 4}px;text-align:center;box-shadow:0 1px 3px #0006}
.e{flex:none;width:${t * 1.55}px;text-align:center;font-size:${t * 0.8}px}
.t{position:relative;flex:none;width:${t * 0.9}px;height:${t}px;margin-right:${t * 0.13}px;border-radius:7px;background:linear-gradient(#fffdf5,#efe6cd);box-shadow:0 4px 0 #b9a878;color:#1b1b1b;font-size:${t * 0.66}px;line-height:${t * 0.96}px;text-align:center}
.t b{position:absolute;right:${-t * 0.16}px;bottom:${-t * 0.16}px;width:${t * 0.48}px;height:${t * 0.48}px;border-radius:50%;background:#e53935;border:2px solid #fff;color:#fff;font:800 ${t * 0.28}px/${t * 0.48 - 4}px Inter}
.q{flex:none;color:${R.sayi};white-space:nowrap;margin-left:auto;margin-right:9px;font-size:${t * 0.58}px;text-shadow:0 2px 2px #0006}
.k{width:${t * 0.9}px;height:${t * 0.9}px;border-radius:50%;background:radial-gradient(circle at 40% 30%,#ff6b60,#d32f2f 65%);font-size:${t * (KOK > 9 ? 0.48 : 0.55)}px;line-height:${t * 0.9}px;text-align:center;box-shadow:0 2px 6px #0006}
.dip{left:0;width:1080px;text-align:center;top:1309px;font-size:21px;font-weight:700;color:#dfe3ee}
.not{left:69px;width:942px;height:${dipH}px;top:${dipY}px;border-radius:18px;background:#fffdf6;box-shadow:0 5px 0 #c9b98b;color:#1b1b1b;font-size:24px;line-height:32px;text-align:center;padding-top:12px}.not b{color:#c62828}.t.v{background:linear-gradient(#ef5350,#c62828);color:#fff;box-shadow:0 4px 0 #8e1b1b}${k.ek ?? ""}</style>
<div class="a fon"></div><svg class="a" style="left:0;top:0" width="1080" height="1350">${yildiz}</svg>
<div class="a logo"><b>√</b><span>KELİMELERİN GÜCÜ</span></div><div class="a em" style="left:32px">${k.sol}</div><div class="a em" style="left:937px">${k.sag}</div>
<h1 class="a">${k.baslik[0]} <b>${k.baslik[1]}</b></h1><div class="a sub">${k.karisik ? k.alt : `${k.alt}, ${k.hepsi ?? "hepsinin"} kök değeri <b>${KOK}</b>`}</div>
${k.kelimeler.map(satir).join("")}${dipH ? `<div class="a not">${dip.join("<br>")}</div>` : ""}<div class="a dip">Kelimelerin Gücü sayfası · Word Uzay Okey · Yılmaz Savaş</div>`;
const kutu = nasil({ w: k.ornek, panel: 1, y0: kutuY, y1: kutuY + kutuH, x0: 70, x1: 1010 }, "");
const b = await chromium.launch();
const g = await b.newPage({ viewport: { width: 1080, height: 1350 } });
await g.setContent(kutu.replace("</style>", "</style>" + govde));
await g.evaluate(() => document.fonts.ready);
// Uzun başlık iki yandaki simgelere değmesin
await g.evaluate(() => { const h = document.querySelector("h1"), r = document.createRange(); r.selectNodeContents(h); const w = r.getBoundingClientRect().width; if (w > 760) h.style.fontSize = `${88 * 760 / w}px`; });
const tasan = await g.evaluate(() => [...document.querySelectorAll(".r")].filter((r) => r.scrollWidth > r.clientWidth + 1).length);
if (tasan) console.error(`UYARI: ${tasan} satır taşıyor (t küçültülmeli)`);
await g.screenshot({ path: cikti, type: "jpeg", quality: 93 });
await b.close();
