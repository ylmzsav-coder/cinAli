/**
 * Uygulama simgesi (özgün çizim): yeşil zemin, beyaz taşın üstünde yan yana A (yeşil), B (mavi), C (kırmızı);
 * altında renkli taşlarda WORD (açılış ekranındaki gibi), en altta OKEY. public/icon.svg, web simgeleri ve Android mipmap'leri üretir.
 * Kullanım: node tools/icon.mjs
 */
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright"); // önceden kurulu tarayıcı
import { mkdirSync, writeFileSync } from "node:fs";

const FONT = "DejaVu Sans, Arial, Helvetica, sans-serif";
// İçerik (zemin hariç); 512x512 koordinat
const content = `
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe08a"/><stop offset="1" stop-color="#f0a500"/></linearGradient></defs>
  <!-- Beyaz taş: daraltılmış (alçak), üstünde yan yana A B C -->
  <rect x="86" y="58" width="340" height="150" rx="26" fill="#000" opacity="0.30" transform="translate(5 8)"/>
  <rect x="86" y="58" width="340" height="150" rx="26" fill="#fbf3df" stroke="#c9b98f" stroke-width="7"/>
  <rect x="90" y="190" width="332" height="14" rx="6" fill="#c62828"/>
  <text x="155" y="172" font-family="${FONT}" font-size="118" font-weight="900" text-anchor="middle" fill="#2e7d32">A</text>
  <text x="256" y="172" font-family="${FONT}" font-size="118" font-weight="900" text-anchor="middle" fill="#1565c0">B</text>
  <text x="357" y="172" font-family="${FONT}" font-size="118" font-weight="900" text-anchor="middle" fill="#c62828">C</text>
  <!-- WORD: açılış ekranındaki gibi renkli taşlar (W kırmızı, O mavi, R turuncu, D yeşil), altında OKEY (altın) -->
  <defs><linearGradient id="t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#fbf3df"/></linearGradient></defs>
  <rect x="76" y="240" width="84" height="105" rx="14" fill="#000" opacity="0.35" transform="translate(0 8)"/>
  <rect x="76" y="240" width="84" height="105" rx="14" fill="#8c7b52" transform="translate(0 5)"/>
  <rect x="76" y="240" width="84" height="105" rx="14" fill="url(#t)" stroke="#c9b98f" stroke-width="2"/>
  <text x="118" y="316" font-family="${FONT}" font-size="64" font-weight="900" text-anchor="middle" fill="#c62828">W</text>
  <rect x="168" y="240" width="84" height="105" rx="14" fill="#000" opacity="0.35" transform="translate(0 8)"/>
  <rect x="168" y="240" width="84" height="105" rx="14" fill="#8c7b52" transform="translate(0 5)"/>
  <rect x="168" y="240" width="84" height="105" rx="14" fill="url(#t)" stroke="#c9b98f" stroke-width="2"/>
  <text x="210" y="316" font-family="${FONT}" font-size="64" font-weight="900" text-anchor="middle" fill="#1565c0">O</text>
  <rect x="260" y="240" width="84" height="105" rx="14" fill="#000" opacity="0.35" transform="translate(0 8)"/>
  <rect x="260" y="240" width="84" height="105" rx="14" fill="#8c7b52" transform="translate(0 5)"/>
  <rect x="260" y="240" width="84" height="105" rx="14" fill="url(#t)" stroke="#c9b98f" stroke-width="2"/>
  <text x="302" y="316" font-family="${FONT}" font-size="64" font-weight="900" text-anchor="middle" fill="#e09100">R</text>
  <rect x="352" y="240" width="84" height="105" rx="14" fill="#000" opacity="0.35" transform="translate(0 8)"/>
  <rect x="352" y="240" width="84" height="105" rx="14" fill="#8c7b52" transform="translate(0 5)"/>
  <rect x="352" y="240" width="84" height="105" rx="14" fill="url(#t)" stroke="#c9b98f" stroke-width="2"/>
  <text x="394" y="316" font-family="${FONT}" font-size="64" font-weight="900" text-anchor="middle" fill="#2e7d32">D</text>
  <text x="258" y="448" font-family="${FONT}" font-size="112" font-weight="900" letter-spacing="10" text-anchor="middle" fill="url(#g)" stroke="#7a4b00" stroke-width="5" paint-order="stroke">OKEY</text>`;
const BG = "#0f5132";
const full = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="96" fill="${BG}"/>${content}</svg>`;
const square = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="${BG}"/>${content}</svg>`;
const round = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><circle cx="256" cy="256" r="256" fill="${BG}"/><g transform="translate(256 256) scale(0.86) translate(-256 -256)">${content}</g></svg>`;
const fg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${content}</svg>`;
const bg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="${BG}"/></svg>`;

writeFileSync("public/icon.svg", full + "\n");
const browser = await chromium.launch();
const page = await browser.newPage();
async function png(svg, size, out) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg.replace("<svg ", `<svg width="${size}" height="${size}" `)}</body></html>`);
  await page.screenshot({ path: out, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}
await png(full, 192, "public/icon-192.png");
await png(full, 512, "public/icon-512.png");
const RES = "android/app/src/main/res";
for (const [d, s] of Object.entries({ ldpi: 36, mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 })) {
  mkdirSync(`${RES}/mipmap-${d}`, { recursive: true });
  await png(full, s, `${RES}/mipmap-${d}/ic_launcher.png`);
  await png(round, s, `${RES}/mipmap-${d}/ic_launcher_round.png`);
  await png(fg, s, `${RES}/mipmap-${d}/ic_launcher_foreground.png`);
  await png(bg, s, `${RES}/mipmap-${d}/ic_launcher_background.png`);
}
await png(full, 512, "/tmp/claude-0/-home-user-cinali/3bdcdce5-361b-5269-bd82-a0b0bf024316/scratchpad/icon-new-512.png");
await browser.close();
console.log("simgeler üretildi");
