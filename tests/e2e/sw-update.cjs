/**
 * Yeni sürüm telefona gelir mi (kullanıcının isteği, Aralık 2026: davet linki eski sürümü açıyordu).
 * dist/ bir kopyadan sunulur; sayfa açılıp servis worker kurulur, sonra "yeni sürüm yayımlanır"
 * (index.html'e işaret eklenir, sw.js'deki sürüm değişir). Davet linkiyle yeniden açılınca, sayfanın
 * kendi kodu hiçbir şey yapmasa bile yeni sürüm kısa sürede görünmelidir (skipWaiting + yenileme).
 * Çalıştırma: npm run build && node tests/e2e/sw-update.cjs
 */
const fs = require("fs"), path = require("path"), http = require("http"), os = require("os");
const { chromium } = require("playwright");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sw-up-"));
fs.cpSync("dist", dir, { recursive: true });
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png", ".txt": "text/plain" };
const srv = http.createServer((q, r) => {
  let f = path.join(dir, decodeURIComponent(new URL(q.url, "http://x").pathname));
  if (f.endsWith("/")) f += "index.html";
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": types[path.extname(f)] || "application/octet-stream", "cache-control": "no-cache" });
  fs.createReadStream(f).pipe(r);
}).listen(0);
const URL0 = `http://localhost:${srv.address().port}/`;
let fails = 0;
const check = (name, ok, info = "") => { console.log(`${ok ? "✓" : "✗"} ${name}${ok ? "" : " " + info}`); if (!ok) fails++; };
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  // Çok eski sürümdeki gibi: sayfanın kodu bekleyen yeni sürümü devreye sokmaz (SKIP_WAITING mesajı gitmez)
  await p.addInitScript(() => {
    const post = ServiceWorker.prototype.postMessage;
    ServiceWorker.prototype.postMessage = function (m, ...r) { if (m && m.type === "SKIP_WAITING") return; return post.call(this, m, ...r); };
  });
  await p.goto(URL0);
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload(); // ikinci açılışta sayfa servis worker'dan gelir (telefondaki gibi)
  await p.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 30000 }).catch(() => {});
  check("servis worker kuruldu ve sayfayı yönetiyor", await p.evaluate(() => !!navigator.serviceWorker.controller));
  // Yeni sürüm yayımlanır: index.html'de işaret, sw.js'de index.html'in sürümü değişir
  const idx = path.join(dir, "index.html");
  fs.writeFileSync(idx, fs.readFileSync(idx, "utf8").replace("<head>", '<head><meta name="surum-testi" content="yeni">'));
  const sw = path.join(dir, "sw.js");
  fs.writeFileSync(sw, fs.readFileSync(sw, "utf8").replace(/(\{url:"index\.html",revision:")[^"]*"/, `$1yeni${Date.now()}"`));
  // Davet linkiyle açılış: ilk açılışta yeni sürüm arka planda iner; en geç ikinci açılışta görünmelidir
  await p.goto(URL0 + "?davet=TEST12");
  await p.waitForTimeout(8000);
  await p.goto(URL0 + "?davet=TEST12");
  await p.waitForTimeout(3000);
  check("davet linkiyle ikinci açılışta yeni sürüm görünür (eski sayfa kodu yardım etmese bile)", await p.evaluate(() => !!document.querySelector('meta[name="surum-testi"]')));
  await b.close(); srv.close(); fs.rmSync(dir, { recursive: true, force: true });
  console.log(fails ? `\n✗ ${fails} hata` : "\n✓ sürüm güncelleme testi geçti");
  process.exit(fails ? 1 : 0);
})();
