/**
 * Hazır bir kartın (1080 × 1350 jpg) "Nasıl hesaplanır?" harflerini Kök sayfası stiliyle yeniden çizer.
 *   node tools/power-kart/nasil.mjs isler.json cikti-klasoru
 * isler.json: [{ img, w: kelime, y0, y1, x0, x1, cw }]  → harf kartlarının yeri (cw: bir harf kartının eni)
 *             [{ img, w, y0, y1, x0, x1, panel: 1 }]    → alttaki beyaz yazı kutusunun yerine harfli kutu (y0: satırların altı, y1: en çok 1294)
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, join } from "node:path";
import { harfSvg } from "./harfler.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");

const kok = new URL("../../", import.meta.url).pathname;
const tablo = readFileSync(kok + "src/strokes.ts", "utf8").match(/STROKES[^{]*\{([\s\S]*?)\};/)[1];
export const SAYI = Object.fromEntries([...tablo.matchAll(/(\p{Lu}):\s*(\d)/gu)].map((m) => [m[1], +m[2]]));

/** 28 → "28 › 2+8 = 10": kök sayısı 1'den 10'a kadardır; 10 kalır, 1'e inmez (kullanıcının kararı, 31.12.2026). */
export function indirge(n) {
  let s = `<b>${n}</b>`;
  while (n > 10) { const r = [...String(n)]; n = r.reduce((a, b) => a + +b, 0); s += ` › ${r.join("+")} = ${n > 10 ? n : `<b>${n}</b>`}`; }
  return s;
}
const etiket = (c, h, k) => `<div class="et">${harfSvg(c, false, `height="${k ? h * 1.25 : h}"`, k)}<span>=</span><b>${SAYI[c]}</b></div>`;

export function html(is, foto) {
  const hs = [...is.w], harf = hs.filter((c) => c !== " "), k = /[ÇŞ]/.test(is.w);
  for (const c of harf) if (!SAYI[c]) throw new Error(is.w + ": " + c);
  const top = harf.reduce((s, c) => s + SAYI[c], 0);
  let ic = "";
  if (is.panel) {
    const y = is.y0, h = is.y1 - is.y0, genis = h >= 195;
    const boy = h - 78 - (genis ? 34 : 0), en = Math.min(Math.floor((is.x1 - is.x0 - 40) / hs.length) - 9, Math.max(74, Math.round(boy * 0.8)));
    ic = `<div class="panel" style="left:${is.x0 - 1}px;top:${y}px;width:${is.x1 - is.x0 + 2}px;height:${h}px">
      <div class="bas"${harf.length > 9 ? ` style="font-size:21px"` : ""}><i>✏️ Nasıl hesaplanır?</i> ${is.w} = ${harf.map((c) => SAYI[c]).join("+")} = ${indirge(top)}</div>
      ${genis ? `<div class="kural">Her harf, kalemin kaç hareketle yazıldığı kadar sayılır</div>` : ""}
      <div class="sira">${hs.map((c) => c === " " ? `<span style="width:10px"></span>` : `<div class="mini" style="width:${en}px;height:${boy + 38}px">${harfSvg(c, true, `width="${en - 6}" height="${boy}"`, k)}${etiket(c, 23, k)}</div>`).join("")}</div></div>`;
  } else {
    const n = harf.length, h = is.y1 - is.y0 + 4, ad = (is.x1 - is.x0 - is.cw) / (n - 1);
    ic = harf.map((c, i) => {
      const yan = h < 130;
      return `<div class="kart" style="left:${is.x0 - 2 + i * ad}px;top:${is.y0 - 2}px;width:${is.cw + 4}px;height:${h}px">${yan
        ? `<div style="display:flex;justify-content:center;align-items:center;gap:8px">${harfSvg(c, true, `height="${h - 32}"`, k)}${harfSvg(c, false, `height="${h - 54}"`, k)}</div><div class="et k">${c} <span>=</span> <b>${SAYI[c]}</b></div>`
        : `${harfSvg(c, true, `width="${is.cw - 4}" height="${h - 54}"`, k)}${etiket(c, 36, k)}`}</div>`;
    }).join("");
  }
  return `<meta charset="utf8"><style>*{box-sizing:border-box;margin:0}body{width:1080px;height:1350px;position:relative;font-family:Inter,'Noto Color Emoji';font-weight:800;color:#1b1b1b;background:url(${foto}) 0 0/1080px 1350px}
.kart,.panel{position:absolute;background:linear-gradient(#fffdf6,#f4ecd6);border-radius:16px;box-shadow:0 7px 0 #c9b98b;text-align:center}
.kart{padding-top:5px}.kart svg,.mini svg{display:block;margin:0 auto}
.et{display:flex;justify-content:center;align-items:center;gap:5px;font-size:27px;height:42px}.et svg{margin:0;flex:none}.et b,.bas b,.bas i{color:#d32f2f;font-style:normal}.et.k{height:24px;font-size:23px}
.panel{padding:8px 10px 0;white-space:nowrap}.bas{font-size:23px;height:30px}.sira{display:flex;justify-content:center;gap:9px}
.kural{font-size:20px;height:32px;color:#5d4a1f}.mini{border:2px solid #d8c99c;border-radius:10px;background:#fff;padding-top:3px}.mini .et{height:30px;font-size:21px;gap:3px}
</style>${ic}`;
}

const [, , isler, cikti] = process.argv;
if (isler && process.argv[1].endsWith("nasil.mjs")) {
  const b = await chromium.launch();
  const g = await b.newPage({ viewport: { width: 1080, height: 1350 } });
  for (const is of JSON.parse(readFileSync(isler, "utf8"))) {
    const foto = "data:image/jpeg;base64," + readFileSync(kok + "public/" + is.img).toString("base64");
    await g.setContent(html(is, foto));
    await g.evaluate(() => document.fonts.ready);
    await g.screenshot({ path: join(cikti, basename(is.img)), type: "jpeg", quality: 93 });
  }
  await b.close();
}
