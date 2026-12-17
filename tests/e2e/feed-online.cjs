// Çevrimiçi Akış: iki oyuncu (emülatör). Önce: VITE_FIREBASE_EMULATOR=1 npx vite build --outDir dist-online,
// npx vite preview --outDir dist-online --host 127.0.0.1 --port 4174 &, sonra
// npx firebase emulators:exec --project demo-cinali --only auth,firestore,functions "node tests/e2e/feed-online.cjs"
const { chromium, devices } = require("playwright");
const BASE = "http://127.0.0.1:4174/";
const W = (p, ms) => p.waitForTimeout(ms);
let ok = true; const check = (l, c, x = "") => { console.log(`${c ? "✓" : "✗"} ${l}${x ? " — " + x : ""}`); if (!c) ok = false; };
async function until(fn, ms = 15000) { const end = Date.now() + ms; while (Date.now() < end) { if (await fn().catch(() => false)) return true; await new Promise((r) => setTimeout(r, 250)); } return false; }
// Ayşe'nin yüklediği profil fotoğrafı (256 × 256 JPEG yerine küçük geçerli bir JPEG)
const PHOTO = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=";
async function player(browser, name, photo) {
  const p = await (await browser.newContext({ ...devices["Pixel 7 landscape"] })).newPage();
  p.setDefaultTimeout(15000); p.errors = []; p.on("pageerror", (e) => p.errors.push(e.message));
  await p.goto(BASE);
  await p.evaluate(([name, photo]) => {
    localStorage.clear();
    localStorage.setItem("wordokey.account", '{"method":"guest"}'); localStorage.setItem("wordokey.birthYear", "1980");
    localStorage.setItem("wordokey.welcomeSeen", "1"); localStorage.setItem("wordokey.news.words3", "1");
    localStorage.setItem("wordokey.legalConsent", JSON.stringify({ v: "2026-12-09" }));
    localStorage.setItem("cinali.settings", JSON.stringify({ name, uiLang: "tr", gameLang: "tr", music: false, sound: false, vibration: false }));
    if (photo) localStorage.setItem("wordokey.avatarUpload", photo);
  }, [name, photo]);
  await p.reload(); await W(p, 800);
  if (await p.locator(".splash-hit").count()) await p.locator(".splash-hit").tap();
  await until(async () => /\d/.test(await p.locator(".kumbara-balance").innerText()), 20000);
  const welcome = p.locator(".modal .primary").first();
  if (await welcome.count()) await welcome.tap().catch(() => {});
  await W(p, 500);
  return p;
}
(async () => {
  const b = await chromium.launch();
  const A = await player(b, "Ayse", PHOTO), B = await player(b, "Bora");
  await A.locator(".leader-feed-mine").tap();
  await A.locator(".feed-compose button[role=tab]").nth(2).tap();
  await A.locator(".feed-compose textarea").fill("Benimle 10.000'lik düello isteyen yorum yazsın!");
  await A.locator(".feed-compose-bar button.primary").tap();
  check("A: paylaşım sunucuya gitti ve akışta", await until(async () => (await A.locator(".feed-post").count()) === 1));
  await A.locator(".feed-compose textarea").fill("ikinci");
  await A.locator(".feed-compose-bar button.primary").tap();
  check("A: 60 sn dolmadan ikinci paylaşım: sunucu uyarısı", await until(async () => /hızlı/i.test(await A.locator(".feed-compose .feed-err").innerText())));
  await B.locator(".leader-feed-all").tap();
  check("B: A'nın paylaşımını genel akışta görür", await until(async () => (await B.locator(".feed-post .feed-author-name").first().innerText()) === "Ayse"));
  check("B: Ayşe'nin profil fotoğrafını akışta görür", await until(async () => /base64/.test(await B.locator(".feed-post .avatar").first().getAttribute("style") || "")));
  check("B: başkasının paylaşımında şikâyet var, silme yok", (await B.locator(".feed-post .feed-report").count()) === 1 && (await B.locator(".feed-post .feed-del:not(.feed-report)").count()) === 0);
  await B.locator(".feed-post .feed-actions button").nth(0).tap();
  await B.locator(".feed-post .feed-actions button").nth(1).tap();
  await B.locator(".feed-c-form input").fill("Ben varım!"); await B.locator(".feed-c-form button").tap();
  check("B: yorum görünür", await until(async () => (await B.locator(".feed-c").count()) === 1));
  await B.locator(".feed-post .feed-author-name").first().tap();
  check("B: A'nın sayfası açılır, paylaşımı orada", await until(async () => (await B.locator(".feed-me-name").innerText()) === "Ayse" && (await B.locator(".feed-post").count()) === 1));
  check("B: A'nın sayfasında 0 Takipçiler 0 Takip", await until(async () => /^0\s*Takipçiler\s*0\s*Takip$/.test((await B.locator(".feed-followers").innerText()).trim())));
  // Ayşe'yi 1.250 kişi listesine eklemiş, Ayşe 2 kişiyi eklemiş gibi kayıt yazılır (binlik ayracı da denenir)
  {
    const DB = "http://127.0.0.1:8080/v1/projects/demo-cinali/databases/(default)/documents";
    const H = { Authorization: "Bearer owner", "Content-Type": "application/json" };
    const posts = await (await fetch(`${DB}/feedPosts`, { headers: H })).json();
    const aUid = posts.documents.find((d) => d.fields.name?.stringValue === "Ayse").fields.uid.stringValue;
    const writes = [];
    for (let i = 0; i < 1250; i++) writes.push({ update: { name: `projects/demo-cinali/databases/(default)/documents/users/fan${i}/friends/${aUid}`, fields: { name: { stringValue: "Ayse" }, fid: { stringValue: aUid } } } });
    // Listede görünsünler diye üç takipçinin oyuncu kaydı
    for (const [i, n] of [[0, "Zeynep"], [1, "Mert"], [10, "Elif"]]) writes.push({ update: { name: `projects/demo-cinali/databases/(default)/documents/users/fan${i}`, fields: { name: { stringValue: n }, gamesPlayed: { integerValue: "10" }, gamesWon: { integerValue: "6" } } } });
    for (let i = 0; i < 2; i++) writes.push({ update: { name: `projects/demo-cinali/databases/(default)/documents/users/${aUid}/friends/pal${i}`, fields: { name: { stringValue: "Pal" }, fid: { stringValue: `pal${i}` } } } });
    for (let i = 0; i < writes.length; i += 400) await fetch(`${DB}:commit`, { method: "POST", headers: H, body: JSON.stringify({ writes: writes.slice(i, i + 400) }) });
  }
  await B.locator(".feed-back").tap();
  await B.locator(".feed-post .feed-author-name").first().tap();
  check("B: kayıtlardan sonra 1.250 Takipçiler 2 Takip", await until(async () => /^1\.250\s*Takipçiler\s*2\s*Takip$/.test((await B.locator(".feed-followers").innerText()).trim())));
  await B.locator(".feed-follow-followers").tap();
  check("B: Takipçiler'e basınca liste açılır", await until(async () => (await B.locator(".feed-follow-row").count()) === 3));
  check("B: listede adlar sıralı", (await B.locator(".feed-follow-name").allInnerTexts()).join(",") === "Elif,Mert,Zeynep");
  await B.screenshot({ path: process.env.SHOT_DIR ? `${process.env.SHOT_DIR}/follow-list.png` : "/dev/null" }).catch(() => {});
  await B.locator(".feed-follow-row").first().tap();
  check("B: listeden oyuncuya basınca onun sayfası açılır", await until(async () => (await B.locator(".feed-me-name").innerText()) === "Elif" && (await B.locator(".feed-follow-modal").count()) === 0));
  await B.locator(".feed-back").tap();
  await B.locator(".feed-post .feed-author-name").first().tap();
  await until(async () => (await B.locator(".feed-me-name").innerText()) === "Ayse");
  await B.locator(".feed-follow-following").tap();
  check("B: Takip listesi açılır (kaydı olmayanlar gösterilmez)", await until(async () => (await B.locator(".feed-follow-modal .feed-empty").count()) === 1));
  await B.locator(".feed-follow-modal .profile-close").tap();
  await B.screenshot({ path: process.env.SHOT_DIR ? `${process.env.SHOT_DIR}/feed-player.png` : "/dev/null" }).catch(() => {});
  await B.locator(".feed-player-req").tap();
  check("B: oyuncu sayfasında fotoğrafı şikâyet düğmesi", (await B.locator(".feed-photo-report").count()) === 1);
  check("B: oyun isteği penceresi açılır (oyun seçimi)", await until(async () => (await B.locator(".game-req-modal").count()) === 1));
  // Oyun biçimi: Canlı (seçili) / Bekleyen oyun (hamle 36 saat)
  check("B: oyun isteğinde Canlı / Bekleyen oyun seçimi", (await B.locator(".game-req-live.on").count()) === 1 && (await B.locator(".game-req-wait").count()) === 1);
  await B.locator(".game-req-wait").tap();
  check("B: Bekleyen oyun seçilir", (await B.locator(".game-req-wait.on").count()) === 1 && /36/.test(await B.locator(".game-req-wait").innerText()));
  await B.screenshot({ path: process.env.SHOT_DIR ? `${process.env.SHOT_DIR}/game-req-async.png` : "/dev/null" }).catch(() => {});
  await B.locator(".game-req-modal .link").tap();
  // Takip et: düğme "Takip ediliyor" olur, takipçi sayısı artar; A'ya bildirim gider
  check("B: oyuncu sayfasında Takip et düğmesi", (await B.locator(".feed-follow-toggle").innerText()).includes("Takip et"));
  await B.locator(".feed-follow-toggle").tap();
  check("B: takip edince düğme Takip ediliyor, A: 1.251 takipçi", await until(async () => /Takip ediliyor/.test(await B.locator(".feed-follow-toggle").innerText()) && /^1\.251\s*Takipçiler/.test((await B.locator(".feed-followers").innerText()).trim())));
  check("B: takip bilgi notu", await until(async () => /takip ediyorsun/.test(await B.locator(".feed-note").innerText())));
  await B.locator(".feed-note button.primary").tap();
  await B.screenshot({ path: process.env.SHOT_DIR ? `${process.env.SHOT_DIR}/feed-follow.png` : "/dev/null" }).catch(() => {});
  await B.locator(".feed-back").tap();
  await B.locator(".feed-post .feed-author-name").first().tap();
  check("B: sayfa yeniden açılınca da Takip ediliyor (sunucudan)", await until(async () => /Takip ediliyor/.test(await B.locator(".feed-follow-toggle").innerText())));
  // A: Akış kapanınca ana menüde "Bora seni takip etmeye başladı" penceresi; "Akışına bak" Bora'nın sayfasını açar
  await A.locator(".feed-close").tap();
  check("A: ana menüde takip bildirimi", await until(async () => /Bora seni takip etmeye başladı/.test(await A.locator(".follow-notice").innerText()), 40000));
  await A.screenshot({ path: process.env.SHOT_DIR ? `${process.env.SHOT_DIR}/follow-notice.png` : "/dev/null" }).catch(() => {});
  await A.locator(".follow-notice button.primary").tap();
  check("A: Akışına bak, Bora'nın sayfasını açar", await until(async () => (await A.locator(".feed-me-name").innerText()) === "Bora"));
  await A.locator(".feed-close").tap(); await W(A, 600);
  check("A: görülen bildirim yeniden çıkmaz", (await A.locator(".follow-notice").count()) === 0);
  await A.locator(".leader-feed-mine").tap();
  // A tarafında yenile: beğeni ve yorum görünür, yorumcuya istek düğmesi
  await A.locator(".feed-close").tap(); await A.locator(".leader-feed-all").tap();
  check("A: beğeni 1 ve Bora'nın yorumu görünür", await until(async () => /· 1/.test(await A.locator(".feed-post .feed-actions button").nth(0).innerText()) && (await A.locator(".feed-c").count()) === 1));
  await A.locator(".feed-c .feed-c-req").tap();
  check("A: yorumcuya oyun isteği penceresi", await until(async () => (await A.locator(".game-req-modal").count()) === 1));
  await A.locator(".game-req-modal .link").tap();
  await A.locator(".feed-close").tap(); await A.locator(".leader-feed-mine").tap();
  check("A: Paylaşımlarım sekmesinde kendi paylaşımı", await until(async () => (await A.locator(".feed-me").count()) === 1 && (await A.locator(".feed-post").count()) === 1));
  check("A: kendi kartında da 1.251 Takipçiler 2 Takip", await until(async () => /^1\.251\s*Takipçiler\s*2\s*Takip$/.test((await A.locator(".feed-followers").innerText()).trim())));
  await A.screenshot({ path: process.env.SHOT_DIR ? `${process.env.SHOT_DIR}/feed-mine.png` : "/dev/null" }).catch(() => {});
  // Profiline bakanlar: Bora, Ayşe'nin sayfasını açtı; Ayşe'nin listesinde önce gizli ("?"), 100 çiple adı görünür
  check("A: kartında Profiline bakanlar düğmesi (sayı > 0)", await until(async () => /Profiline bakanlar\s*[1-9]/.test(await A.locator(".feed-views-btn").innerText())));
  await A.locator(".feed-views-btn").tap();
  check("A: listede gizli bakan: bulanık resim ve ?", await until(async () => (await A.locator(".feed-views-row.is-hidden").count()) === 1 && (await A.locator(".feed-views-row .feed-views-blur").count()) === 1));
  check("A: gizliyken Bora'nın adı sayfada yok", !(await A.locator(".feed-views-modal").innerText()).includes("Bora"));
  await A.screenshot({ path: process.env.SHOT_DIR ? `${process.env.SHOT_DIR}/views-hidden.png` : "/dev/null" }).catch(() => {});
  A.once("dialog", (d) => d.accept());
  await A.locator(".feed-views-eye").tap();
  check("A: 100 çiple açınca Bora'nın adı görünür", await until(async () => (await A.locator(".feed-views-row:not(.is-hidden) .feed-follow-name").allInnerTexts()).join() === "Bora"));
  await A.screenshot({ path: process.env.SHOT_DIR ? `${process.env.SHOT_DIR}/views-open.png` : "/dev/null" }).catch(() => {});
  await A.locator(".feed-views-row:not(.is-hidden)").tap();
  check("A: açılan kişiye basınca Bora'nın akış sayfası", await until(async () => (await A.locator(".feed-me-name").innerText()) === "Bora" && (await A.locator(".feed-views-modal").count()) === 0));

  // Bekleyen oyun: Bora'ya Word 101 isteği (hamle 36 saat) → bekleme odası, Profilim → Aktif oyunlarım
  await A.locator(".feed-player-req").tap();
  await until(async () => (await A.locator(".game-req-modal").count()) === 1);
  await A.locator(".game-req-wait").tap();
  await A.locator(".game-req-modal .game-req-w101").tap();
  check("A: bekleyen oyun masası açılır (davet bekler notu)", await until(async () => (await A.locator(".async-to-menu").count()) === 1 && /36/.test(await A.locator(".async-note").innerText())));
  await A.screenshot({ path: process.env.SHOT_DIR ? `${process.env.SHOT_DIR}/async-waiting.png` : "/dev/null" }).catch(() => {});
  await A.locator(".async-to-menu").tap();
  await until(async () => (await A.locator(".hub-rate").count()) === 1);
  await A.locator(".hub-rate").tap();
  await A.locator(".profile-async").tap();
  check("A: Aktif oyunlarım: Word 101, Davet bekleniyor", await until(async () => /Word 101[\s\S]*Davet bekleniyor/.test(await A.locator(".async-list").innerText())));
  await A.screenshot({ path: process.env.SHOT_DIR ? `${process.env.SHOT_DIR}/async-list.png` : "/dev/null" }).catch(() => {});
  await A.locator(".async-tab-done").tap();
  check("A: Bitenler sekmesi (henüz boş)", await until(async () => (await A.locator(".async-tab-done.primary").count()) === 1 && /Henüz biten/.test(await A.locator(".async-empty").innerText())));

  check("tarayıcı hatası yok", !A.errors.length && !B.errors.length, [...A.errors, ...B.errors].join(" | "));
  console.log(ok ? "HEPSİ GEÇTİ" : "HATA VAR");
  await b.close(); process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e.message.split("\n")[0]); process.exit(1); });
