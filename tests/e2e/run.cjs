/**
 * Uçtan uca (tarayıcı) testleri: derlenmiş oyunu gerçek bir tarayıcıda oynar ve denetler.
 *   npm run build && npx vite preview --port 4173 &  node tests/e2e/run.cjs
 * Herhangi bir denetim başarısız olursa çıkış kodu 1 olur (CI kırmızı yanar, e-posta uyarısı gider).
 */
// Kök değeri 8 olan kelime sayısı (sözlükten kelime çıkarılınca değişir): listeden okunur
const N8 = require("fs").readFileSync(require("path").join(__dirname, "../../public/dict/kok8-tr.txt"), "utf8").split("\n").filter((l) => l.trim() && !l.startsWith("#")).length.toLocaleString("tr-TR");
/** En çok puan bonusu (oyuncu 0): elini açanlar arasında en çok puanı yaptıysa masa ödülünün %50'si (eşitlikte paylaşılır). */
function topBonus(g, prize) {
  const r = g.state.lastResult;
  if (!r || r.reason !== "finished" || !r.laidPoints) return 0;
  const pts = r.laidPoints.map((v, i) => (g.state.players[i].opened && v > 0 ? v : 0));
  const m = Math.max(0, ...pts);
  if (m <= 0 || pts[0] !== m) return 0;
  return Math.floor(Math.floor(prize * 0.5) / pts.filter((v) => v === m).length);
}

const { chromium, devices } = require("playwright");
const BASE = process.env.E2E_URL || "http://127.0.0.1:4173/";
const LANGS = ["tr", "en", "de", "fr", "es", "it", "pt"];
/**
 * Paralel çalıştırma: E2E_PART=A|A2|B|B2|B3|B4|C|C2|D|D2|D3|D4 ile yalnızca o parçanın bölümleri çalışır
 * (CI'da on iki iş aynı anda, her biri ~2-3 dk). E2E_PART yoksa bütün bölümler sırayla çalışır.
 */
const PARTS = { P: ["2p"], K: ["7"], G: ["2"], A: ["3"], A2: ["3b"], B: ["5"], B2: ["5b"], B3: ["5c"], B4: ["5d"], C: ["1", "1b"], C2: ["2", "2b", "2p"], D: ["4", "6", "7"], D2: ["7m"], D3: ["7n", "7b"], D4: ["7c", "8", "9"] };
const PART = process.env.E2E_PART || "";
const want = (id) => !PART || (PARTS[PART] || []).includes(id);
let fails = 0;
const check = (label, ok, extra = "") => {
  console.log(`${ok ? "✓" : "✗"} ${label}${extra ? " — " + extra : ""}`);
  if (!ok) fails++;
};
const W = (p, ms) => p.waitForTimeout(ms);

async function fresh(browser, device, opts = {}) {
  const ctx = await browser.newContext({ ...devices[device] });
  const p = await ctx.newPage();
  p.setDefaultTimeout(10000);
  p.errors = [];
  p.on("pageerror", (e) => p.errors.push(e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/favicon|ERR_|Failed to load resource/.test(m.text())) p.errors.push(m.text().slice(0, 200)); });
  await p.goto(BASE);
  await p.evaluate((o) => {
    localStorage.clear();
    localStorage.setItem("wordokey.account", '{"method":"guest"}');
    localStorage.setItem("wordokey.birthYear", "1980");
    ["", ".uzay", ".cifte", ".pisti", ".tavla", ".okey"].forEach((r) => localStorage.setItem("wordokey.chatTerms" + r, "2026-12-01"));
    localStorage.setItem("wordokey.welcomeSeen", "1");
    localStorage.setItem("wordokey.botThinkMs", "0"); // testler hızlı aksın (oyunda 3 sn)
    localStorage.setItem("wordokey.news.words3", "1");
    localStorage.setItem("wordokey.legalConsent", JSON.stringify({ v: "2026-12-09" }));
    localStorage.setItem("cinali.settings", JSON.stringify({ name: "Yılmaz", uiLang: o.lang || "tr", gameLang: o.lang || "tr", music: false, sound: false, speed: "hizli" }));
    // Başarı oranı (Sosyete şartı %76): varsayılan 10 oyunda 9 galibiyet (%90)
    localStorage.setItem("wordokey.stats", JSON.stringify({ gamesPlayed: o.played ?? 10, gamesWon: o.won ?? 9, gamesLost: (o.played ?? 10) - (o.won ?? 9) }));
    localStorage.setItem("cinali.wallet", JSON.stringify({ balance: o.balance ?? 50000, lastDaily: new Date().toISOString().slice(0, 10) }));
  }, opts);
  await p.reload();
  await p.locator(".splash-hit").tap();
  await W(p, 400);
  return p;
}
const bal = async (p) => JSON.parse(await p.evaluate(() => localStorage.getItem("cinali.wallet"))).balance;
const game = async (p) => JSON.parse(await p.evaluate(() => localStorage.getItem("cinali.game") || "null"));
const toHub = async (p) => {
  // Yavaş makinede (CI) açılış ekranı ya da kaydedilmiş oyun geç gelebilir: menü görünene kadar birkaç kez dene
  for (let k = 0; k < 3; k++) {
    await p.evaluate(() => localStorage.removeItem("cinali.game"));
    await p.reload(); await W(p, 500);
    await p.locator(".splash-hit, .hub-main").first().waitFor({ timeout: 5000 }).catch(() => {});
    if (await p.locator(".splash-hit").count()) await p.locator(".splash-hit").tap();
    await W(p, 400);
    if (await p.locator(".hub-main").count()) return;
  }
};

/** Üst çubuktaki öğeler birbirinin üstüne biniyor mu. */
async function topbarOverlaps(p) {
  return p.evaluate(() => {
    const els = [...document.querySelectorAll(".topbar > .title, .topbar-center > *, .topbar-actions > *")];
    const r = els.map((e) => e.getBoundingClientRect());
    let n = 0;
    for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) {
      const a = r[i], c = r[j];
      if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) n++;
    }
    return n + (document.documentElement.scrollWidth > innerWidth + 2 ? 100 : 0);
  });
}

const TABLES = [
  { name: "Çayhane 50", entry: 50, prize: 200, n: 4, open: async (p) => { await p.locator(".cayhane-hub").tap(); await W(p, 300); if (!(await p.locator(".cayhane-lobby").count())) throw new Error("Çayhane lobisi açılmadı: " + (await p.evaluate(() => { const h = document.querySelector(".cayhane-hub"); if (!h) return "düğme yok"; const r = h.getBoundingClientRect(); const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return `düğme ${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}, ekran ${innerWidth}x${innerHeight}, ortadaki: ${t ? t.tagName + "." + t.className : "yok"}, açık: ${[...document.querySelectorAll(".page, .modal, [role=dialog], .overlay")].map((x) => x.className).join(" | ")}`; }))); await p.locator(".cayhane-lobby .room-stake button").nth(1).tap(); await p.locator(".cayhane-lobby .sosyete-sit").tap(); await W(p, 300); await p.locator(".lobby-panel .primary").tap(); } },
  ...[0].map((i) => ({ name: `Çayhane ${[25, 50][i]}`, entry: [25, 50][i], prize: [100, 200][i], n: 4, open: async (p) => { await p.locator(".cayhane-hub").tap(); await W(p, 300); await p.locator(".cayhane-lobby .room-stake button").nth(i).tap(); await p.locator(".cayhane-lobby .sosyete-sit").tap(); await W(p, 300); await p.locator(".lobby-panel .primary").tap(); } })),
  ...[0, 1].map((i) => ({ name: `Çarli ${[100, 250, 500][i]}`, entry: [100, 250, 500][i], prize: [400, 1000, 2000][i], n: 4, open: async (p) => { await p.locator(".carli-hub").tap(); await W(p, 300); await p.locator(".carli-lobby .room-stake button").nth(i).tap(); await p.locator(".carli-lobby .sosyete-sit").tap(); await W(p, 300); await p.locator(".lobby-panel .primary").tap(); } })),
  ...[0, 1, 2].map((i) => ({ name: `Sosyete ${[100, 1000, 10000][i]}`, entry: [100, 1000, 10000][i], prize: [400, 4000, 40000][i], n: 4, open: async (p) => { await p.locator(".usta-hub").tap(); await W(p, 300); await p.locator(".sosyete-lobby .room-stake button").nth(i).tap(); await p.locator(".sosyete-sit").tap(); await W(p, 300); await p.locator(".lobby-panel .primary").tap(); } })),
  ...[0, 1, 2].map((i) => ({ name: `Fifty Cent ${[100, 500, 5000][i]}`, entry: [100, 500, 5000][i], prize: [400, 2000, 20000][i], n: 4, open: async (p) => { await p.locator(".ozel-hub").tap(); await W(p, 300); await p.locator(".ozel-stake button").nth(i).tap(); await p.locator(".ozel-lobby .sosyete-sit").tap(); await W(p, 300); await p.locator(".lobby-panel .primary").tap(); } })),
];
// Seviye sınırı: oyuncu kendi seviyesinde ve bir alt grupta oynar. Masayı açmadan önce başarı oranı o masaya uygun
// yapılır (Çayhane %20, Çarli %40, Fifty Cent %60, Sosyete %90)
const RATE_FOR = (name) => (name.startsWith("Çayhane") ? [10, 2, 0] : name.startsWith("Çarli") ? [10, 4, 1] : name.startsWith("Fifty") ? [10, 6, 2] : name.startsWith("Sosyete") ? [10, 9, 3] : null);
for (const tb of TABLES) {
  const open = tb.open, r = RATE_FOR(tb.name);
  if (r) tb.open = async (p) => {
    await p.evaluate(([pl, w, ti]) => {
      // Mevcut oran bu masaya izin veriyorsa dokunma (testin kendi oranı korunur); vermiyorsa masaya uygun oran
      const s = JSON.parse(localStorage.getItem("wordokey.stats") || "{}");
      const n = s.gamesPlayed || 0, rate = n ? Math.round(((s.gamesWon || 0) / n) * 100) : 0;
      const tier = rate >= 76 ? 3 : rate >= 50 ? 2 : rate >= 31 ? 1 : 0, need = [0, 31, 50, 76][ti];
      if (rate >= need && (n < 10 || (ti >= tier - 1 && !(ti === 0 && tier >= 1)))) return;
      // Yenilgi sayısına dokunulmaz (oran yalnızca oynanan / kazanılan)
      localStorage.setItem("wordokey.stats", JSON.stringify({ ...s, gamesPlayed: pl, gamesWon: w }));
    }, r);
    await open(p);
  };
}

(async () => {
  const browser = await chromium.launch();

  if (want("1")) {
  console.log("\n== 1. Masalar: giriş ücreti, oyuncu sayısı, birinciye ödeme, kaybedene 0");
  {
    const p = await fresh(browser, "Pixel 7 landscape");
    for (const tb of TABLES) {
      for (const win of [true, false]) {
        const b0 = await bal(p);
        await tb.open(p); await W(p, 1200);
        const g = await game(p); const b1 = await bal(p);
        await p.evaluate((w) => { const g = JSON.parse(localStorage.getItem("cinali.game")); g.state.history = [g.state.players.map((_, i) => (i === (w ? 0 : 1) ? 150 : 20))]; g.state.results = [{ winner: w ? 0 : 1, colorWin: null }]; g.state.phase = "gameOver"; g.state.handNo = g.state.totalHands; localStorage.setItem("cinali.game", JSON.stringify(g)); const _set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k !== "cinali.game") _set.call(this, k, v); }; }, win);
        await p.reload(); await W(p, 600); if (await p.locator(".splash-hit").count()) await p.locator(".splash-hit").tap(); await W(p, 400);
        const b2 = await bal(p);
        check(`${tb.name} ${win ? "kazanınca" : "kaybedince"}`, g?.state.players.length === tb.n && b0 - b1 === tb.entry && b2 - b1 === (win ? tb.prize : 0),
          `kişi ${g?.state.players.length}, giriş ${b0 - b1}, ödeme ${b2 - b1}`);
        await toHub(p);
      }
    }
    // Puanı en yüksek olan değil, ıstakasını ilk bitiren kazanır
    {
      const tb = TABLES[0];
      await tb.open(p); await W(p, 1200);
      const b1 = await bal(p);
      await p.evaluate(() => { const g = JSON.parse(localStorage.getItem("cinali.game")); g.state.history = [g.state.players.map((_, i) => (i === 0 ? 300 : 20))]; g.state.results = [{ winner: 1, colorWin: null }]; g.state.lastResult = { winner: 1, colorWin: null, scores: g.state.history[0], reason: "finished" }; g.state.phase = "gameOver"; g.state.handNo = g.state.totalHands; localStorage.setItem("cinali.game", JSON.stringify(g)); const _set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k !== "cinali.game") _set.call(this, k, v); }; });
      await p.reload(); await W(p, 600); if (await p.locator(".splash-hit").count()) await p.locator(".splash-hit").tap(); await W(p, 400);
      await p.locator(".hub-right .primary.big").first().tap().catch(() => {}); await W(p, 1000);
      const txt = await p.locator(".winner").first().innerText().catch(() => "");
      check("puanı en yüksek olan değil, ıstakasını ilk bitiren kazanır (300 puanlı oyuncu ödül almaz)", (await bal(p)) === b1 && /Kazanan/.test(txt) && !txt.includes("Yılmaz"), `ödeme ${(await bal(p)) - b1}, ekranda "${txt}"`);
      await toHub(p);
    }
    // Fiyat değişmeden önce başlamış Sosyete oyunu (kayıtta fiyat yok) eski fiyatla biter: 500 giriş → 2.000 ödül
    {
      const sos = TABLES.find((x) => x.name === "Sosyete 100");
      await sos.open(p); await W(p, 1200);
      const g0 = await game(p);
      check("yeni oyun kendi fiyatını kaydeder", g0?.entry === 100 && g0?.prize === 400, JSON.stringify({ entry: g0?.entry, prize: g0?.prize }));
      const b1 = await bal(p);
      await p.evaluate(() => { const g = JSON.parse(localStorage.getItem("cinali.game")); delete g.entry; delete g.prize; g.state.history = [g.state.players.map((_, i) => (i === 0 ? 150 : 20))]; g.state.results = [{ winner: 0, colorWin: null }]; g.state.phase = "gameOver"; g.state.handNo = g.state.totalHands; localStorage.setItem("cinali.game", JSON.stringify(g)); const _set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k !== "cinali.game") _set.call(this, k, v); }; });
      await p.reload(); await W(p, 600); if (await p.locator(".splash-hit").count()) await p.locator(".splash-hit").tap(); await W(p, 400);
      check("güncellemeden önce başlamış Sosyete oyunu eski fiyatla ödenir (2.000)", (await bal(p)) - b1 === 2000, `ödeme ${(await bal(p)) - b1}`);
      await toHub(p);
    }
    check("masalarda tarayıcı hatası yok", !p.errors.length, p.errors.slice(0, 2).join(" | "));
  }
  }

  if (want("1b")) {
  console.log("\n== 1b. Kimse bitiremedi (deste bitti): kaybeden yok, ücret yeni oyuna, çıkarsa iade");
  {
    const p = await fresh(browser, "Pixel 7 landscape", { balance: 1000, played: 0, won: 0 });
    const deckOut = async () => {
      await p.evaluate(() => {
        const g = JSON.parse(localStorage.getItem("cinali.game"));
        g.state.history = [g.state.players.map((_, i) => 100 + i)];
        g.state.results = [{ winner: null, colorWin: null }];
        g.state.lastResult = { winner: null, colorWin: null, scores: g.state.history[0], reason: "deckEmpty" };
        g.state.phase = "gameOver"; g.state.handNo = g.state.totalHands;
        localStorage.setItem("cinali.game", JSON.stringify(g)); const _set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k !== "cinali.game") _set.call(this, k, v); };
      });
      await p.reload(); await W(p, 600); if (await p.locator(".splash-hit").count()) await p.locator(".splash-hit").tap(); await W(p, 400);
      if (await p.locator(".hub-right .primary.big").count()) { await p.locator(".hub-right .primary.big").first().tap(); await W(p, 800); }
    };
    await TABLES[0].open(p); await W(p, 1200);
    await deckOut();
    check("deste bitince ödeme yok, kesinti yok (bakiye 950)", (await bal(p)) === 950, String(await bal(p)));
    check("kaybeden yok ekranı ve iki seçenek", (await p.getByText("Yeni oyun (ücretsiz)").count()) === 1 && (await p.getByText(/Masadan çık · 50 çip iade/).count()) === 1);
    await p.getByText("Yeni oyun (ücretsiz)").tap(); await W(p, 1200);
    const g2 = await game(p);
    check("yeni oyun ücretsiz başladı (bakiye 950, 4 kişi)", (await bal(p)) === 950 && g2?.state.phase !== "gameOver" && g2?.state.players.length === 4);
    await deckOut();
    await p.getByText(/Masadan çık · 50 çip iade/).tap(); await W(p, 600);
    check("masadan çıkınca ücret kesintisiz iade (bakiye 1000)", (await bal(p)) === 1000 && !(await game(p)), String(await bal(p)));
    const st = JSON.parse(await p.evaluate(() => localStorage.getItem("wordokey.stats") || "{}"));
    check("kaybeden sayılmadı (istatistikte yenilgi yok)", !st.gamesLost);
    check("tarayıcı hatası yok", !p.errors.length, p.errors.slice(0, 2).join(" | "));
  }
  }

  if (want("2")) {
  console.log("\n== 2. Çayhane baştan sona gerçek oyun (bilgisayarlar oynar)");
  {
    const p = await fresh(browser, "Pixel 7 landscape", { balance: 1000 });
    await TABLES[0].open(p); await W(p, 1000);
    await p.evaluate(() => { const g = JSON.parse(localStorage.getItem("cinali.game")); g.state.players[0].isBot = true; localStorage.setItem("cinali.game", JSON.stringify(g)); const _set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k !== "cinali.game") _set.call(this, k, v); }; });
    await p.reload(); await W(p, 600); if (await p.locator(".splash-hit").count()) await p.locator(".splash-hit").tap(); await W(p, 400);
    await p.locator(".hub-right .primary.big").first().tap();
    let g;
    for (let k = 0; k < 600; k++) { await W(p, 250); g = await game(p); if (g?.state.phase === "gameOver" && g.settled) break; }
    const tot = g.state.history.reduce((a, h) => a.map((x, i) => x + h[i]), g.state.players.map(() => 0));
    // Kimse bitiremediyse (deste bitti) kaybeden yok: ödeme yapılmaz, giriş ücreti yeni oyuna devreder
    const carry = !!g.carry;
    // Kazanan: ıstakasını ilk bitiren (puan sırası değil)
    const expected = carry ? 0 : (g.state.lastResult?.winner === 0 ? TABLES[0].prize : 0) + topBonus(g, TABLES[0].prize);
    await W(p, 600);
    check("oyun bitti ve doğru ödendi", g.state.phase === "gameOver" && (await bal(p)) === 1000 - TABLES[0].entry + expected, `bitiren ${g.state.lastResult?.winner ?? "yok"}, puanlar ${tot.join("/")}, bakiye ${await bal(p)}${carry ? " (kimse bitiremedi: ücret devreder)" : ""}`);
    check("sonuç ekranı göründü", (await p.locator(".modal").count()) > 0);
    // Oyun sonu: "Oyuna devam et" ve "Masadan ayrıl"; 9 sn içinde ayrılmazsa aynı masada yeni oyun
    const endBtns = await p.locator(".modal .next-continue, .modal .next-leave").allInnerTexts();
    check("oyun sonunda iki seçenek: Oyuna devam et · Masadan ayrıl (9 sn sayaç)", endBtns.length === 2 && /devam|Yeni oyun/.test(endBtns[0]) && /ayrıl|çık/.test(endBtns[1]) && (await p.locator(".next-auto").count()) === 1, endBtns.join(" | ") + " · " + (await p.locator(".next-auto").innerText().catch(() => "")));
    const bEnd = await bal(p);
    await W(p, 10000);
    const bNew = await bal(p);
    check("9 sn sonra aynı masada yeni oyun kendiliğinden başladı (giriş yeniden alındı)", (await p.locator(".next-continue").count()) === 0 && (await p.locator(".okey-rack").count()) > 0 && bNew === bEnd - (carry ? 0 : TABLES[0].entry), `${bEnd} → ${bNew}`);
    check("oyun sırasında tarayıcı hatası yok", !p.errors.length, p.errors.slice(0, 2).join(" | "));
  }
  }

  if (want("2p")) {
  console.log("\n== 2p. Okey ve 101 Okey (Word 101 Masa 1 ve 2'nin yerine): masalar 100 / 1.000 / 5.000; Pişti; Uzay/Çiftetelli");
  {
    // Oran %90 (10 oyunda 9): masaya oturur, 1.000 çip giriş alınır
    const p = await fresh(browser, "Pixel 7 landscape", { balance: 20000 });
    check("Pratik düğmesi kalktı; Pişti düğmesi Kök Değeri ile aynı sırada; Word 101 Masa 1/2 yerine Okey ve 101 Okey", (await p.locator(".practice-hub").count()) === 0 && (await p.locator(".hub-wordnum-split .pisti-hub").count()) === 1 && (await p.locator(".duel2-hub").count()) === 0 && (await p.locator(".duel-row .numokey-hub").count()) === 1 && (await p.locator(".duel-row .okey101-hub").count()) === 1);
    {
      const q = await fresh(browser, "Pixel 7 landscape", { balance: 1000 });
      await q.evaluate(() => { localStorage.setItem("wordokey.botThinkMs", "60"); localStorage.setItem("wordokey.pistiIntroHide", '"1"'); });
      await q.locator(".pisti-hub").tap(); await W(q, 400);
      check("Pişti: tek masa düğmesi siyah alanı soldan sağa kaplar", await q.evaluate(() => { const b = document.querySelector(".room-stake.single button"); return !!b && b.getBoundingClientRect().width > b.parentElement.getBoundingClientRect().width - 4; }));
      await q.locator(".sosyete-sit").first().tap(); await W(q, 400);
      check("Pişti lobisi açılır: tek masa, giriş 25, kazanana 50", /25/.test(await q.locator("body").innerText()) && /50/.test(await q.locator("body").innerText()) && (await q.locator(".pisti-game, .lobby, .lobby-info").count()) > 0);
      const bal0 = await q.evaluate(() => JSON.parse(localStorage.getItem("cinali.wallet") || "{}").balance);
      await q.locator(".lobby-info button.primary").first().tap(); await W(q, 900);
      check("Pişti masası: elde 4 kart, ortada yer kâğıdı", (await q.locator(".pisti-hand-row .pc").count()) === 4 && (await q.locator(".pisti-pile .pc").count()) >= 1);
      const bal1 = await q.evaluate(() => JSON.parse(localStorage.getItem("cinali.wallet") || "{}").balance);
      check("Pişti girişinde çip düşer", typeof bal0 === "number" && bal1 < bal0, `${bal0} → ${bal1}`);
      // Kartı parmakla ortaya sürükle: yerde kalır
      const card = q.locator(".pisti-hand-row .pc").first();
      const cb = await card.boundingBox(); const pb = await q.locator(".pisti-pile").boundingBox();
      await q.mouse.move(cb.x + cb.width / 2, cb.y + cb.height / 2); await q.mouse.down();
      for (let i = 1; i <= 8; i++) await q.mouse.move(cb.x + cb.width / 2 + ((pb.x + pb.width / 2) - (cb.x + cb.width / 2)) * i / 8, cb.y + cb.height / 2 + ((pb.y + pb.height / 2) - (cb.y + cb.height / 2)) * i / 8);
      await q.mouse.up(); await W(q, 400);
      check("sürüklenen kart masaya bırakılır (elde 3 kart kalır)", (await q.locator(".pisti-hand-row .pc").count()) === 3);
      // Kaybedilen Pişti oyunu profile işlenir (oynanan / kaybedilen oyun ve oyun türü sayısı)
      const st0 = await q.evaluate(() => JSON.parse(localStorage.getItem("wordokey.stats") || "{}"));
      await q.evaluate(() => { const s = JSON.parse(localStorage.getItem("wordokey.pisti")); s.state.phase = "over"; s.state.winner = 1; localStorage.setItem("wordokey.pisti", JSON.stringify(s)); });
      await q.reload(); await W(q, 600);
      if (await q.locator(".splash-hit").count()) { await q.locator(".splash-hit").tap(); await W(q, 400); }
      if (!(await q.locator(".pisti-game").count()) && (await q.locator(".pisti-hub").count())) { await q.locator(".pisti-hub").tap(); await W(q, 600); }
      await W(q, 600);
      const st1 = await q.evaluate(() => JSON.parse(localStorage.getItem("wordokey.stats") || "{}"));
      check("Pişti sonucu profile işlenir (oynanan ve kaybedilen oyun +1, oyun türü sayısı Pişti 1)", (st1.gamesPlayed ?? 0) === (st0.gamesPlayed ?? 0) + 1 && (st1.gamesLost ?? 0) === (st0.gamesLost ?? 0) + 1 && (st1.byGame?.pisti ?? 0) === 1, JSON.stringify({ st0, st1 }));
      check("Pişti: sayfa hatası yok", q.errors ? q.errors.length === 0 : true, (q.errors || []).join(" | "));
      await q.context().close();
    }
    // Okey ve 101 Okey: 4 kişi, masalar 100 → 400, 1.000 → 4.000, 5.000 → 20.000; ıstaka Okey 26, 101 Okey 30 yuva
    for (const [hub, nm, key, tiles] of [[".numokey-hub", "Okey", "wordokey.numokey", [15, 14]], [".okey101-hub", "101 Okey", "wordokey.okey101", [22, 21]]]) {
      await toHub(p);
      // Düğmede giriş yazısı yok (kullanıcının isteği: başlık ve bitmiş el ıstakası); masalar lobide denetlenir
      check(`${nm} düğmesi: yalnızca büyük ıstaka simgesi (yazı ve 🎤 yok, ad aria-label'da)`, (await p.locator(`${hub} .w101-table, ${hub} .nok-mic`).count()) === 0 && ((await p.locator(hub).getAttribute("aria-label")) || "").includes(nm === "Okey" ? "Okey" : "101") && (await p.locator(`${hub} svg, ${hub} .w101-name *`).count()) > 0);
      await p.locator(hub).tap(); await W(p, 400);
      if (await p.locator(".duel-intro-ok").count()) { await p.locator(".duel-intro-ok").tap(); await W(p, 200); }
      const stakes = (await p.locator(".numokey-lobby .room-stake button").allInnerTexts()).map((x) => x.replace(/\s+/g, " "));
      check(`${nm} masaları: 100 → 400, 1.000 → 4.000, 5.000 → 20.000`, stakes.length === 3 && /^\D*100\D+400\b/.test(stakes[0]) && /1\.000.*4\.000/.test(stakes[1]) && /5\.000.*20\.000/.test(stakes[2]), stakes.join(" | "));
      await p.locator(".numokey-lobby .room-stake button").nth(1).tap();
      const b0 = await bal(p);
      await p.locator(".sosyete-sit").first().tap(); await W(p, 400);
      await p.locator(".lobby-info button.primary, .lobby-panel .primary").first().tap(); await W(p, 900);
      const s0 = JSON.parse(await p.evaluate((k) => localStorage.getItem(k), key) || "null");
      const ui = await p.evaluate(() => { const r = document.querySelector(".numokey-game .okey-rack"); const t = document.querySelector(".numokey-game .okey-rack .nt"); const w = document.querySelector(".numokey-game .okey-rack .rack-slot"); return { slots: document.querySelectorAll(".numokey-game .okey-rack .rack-slot").length, cols: r && getComputedStyle(r).gridTemplateColumns.split(" ").length, tw: t?.getBoundingClientRect().width ?? 0, sw: w?.getBoundingClientRect().width ?? 0, seats: document.querySelectorAll(".ok-seat").length }; });
      check(`${nm}: 4 oyuncu, 1.000 giriş alındı, ödül 4.000; eller ${tiles[0]}/${tiles[1]} taş, toplam 106 taş`, s0?.state.players.length === 4 && s0.entry === 1000 && s0.prize === 4000 && (await bal(p)) === b0 - 1000 && s0.state.players.every((x) => x.hand.length <= tiles[0]) && s0.state.players[0].hand.length >= tiles[1] && s0.state.players.reduce((a, x) => a + x.hand.length + x.discards.length, 0) + s0.state.deck.length + 1 + (s0.state.melds ?? []).reduce((a, m) => a + m.tiles.length, 0) === 106, JSON.stringify({ n: s0?.state.players.map((x) => x.hand.length), e: s0?.entry, pr: s0?.prize }));
      const cols = nm === "Okey" ? 13 : 15; // 101 Okey: 2 × 15 = 30 yuva (kullanıcının isteği, 24.12.2026)
      check(`${nm}: ıstaka 2 × ${cols} = ${cols * 2} yuva (boydan boya; taş yükseklikle sınırlı); 3 rakip koltuğu`, ui.slots === cols * 2 && ui.cols === cols && ui.tw > ui.sw * 0.6 && ui.seats === 3, JSON.stringify(ui));
      const top = await p.evaluate(() => { const r = (q) => document.querySelector(q)?.getBoundingClientRect(); const s = r(".numokey-game .ct-top .ok-seat.ok-top"), c = r(".numokey-game .ok-chat"), x = r(".numokey-game .ct-leave"); return { seatTop: !!s, chatRight: !!s && !!c && c.left > s.right && c.right <= x.left + 2, mic: !!document.querySelector(".numokey-game .ok-chat .voice-btn") }; });
      // Eldeki taşlara bağlı değil (elde sarı taş çıkmayabilir): sarı renk değişkeni masada ölçülür
      const orange = await p.evaluate(() => { const g = document.querySelector(".numokey-game"); const b = document.createElement("b"); b.style.color = "var(--c-sari)"; g.appendChild(b); const c = getComputedStyle(b).color; b.remove(); return c === "rgb(239, 108, 0)"; });
      check(`${nm}: sarı taşlar Word Okey'deki turuncu (#ef6c00)`, orange);
      check(`${nm}: karşıdaki oyuncu üst çubukta, sohbet sağda (çıkışın yanında), sesli sohbet düğmesi var`, top.seatTop && top.chatRight && top.mic, JSON.stringify(top));
      // Hamle süresi 38 sn: sıra bana gelince ıstakada sayaç
      await p.waitForSelector(".numokey-game .ok-timer", { timeout: 15000 }).catch(() => {});
      const secs = Number(((await p.locator(".numokey-game .ok-timer").first().getAttribute("aria-label").catch(() => "")) || "").match(/\d+/)?.[0] ?? -1);
      check(`${nm}: sıra bana gelince hamle süresi 38 sn'den geri sayar`, secs > 25 && secs <= 38, `${secs}`);
      // Birkaç tur: sıra bendeyken desteden çek, ilk taşı "At" alanına sürükle
      let moved = 0;
      for (let i = 0; i < 3; i++) {
        await p.waitForSelector(".ok-deck.can, .ok-discard-zone.ready, .numokey-over", { timeout: 15000 }).catch(() => {});
        if (await p.locator(".numokey-over").count()) break;
        if (await p.locator(".ok-deck.can").count()) { await p.locator(".ok-deck").tap(); await W(p, 200); }
        const n0 = await p.locator(".okey-rack .nt").count();
        const tb = await p.locator(".okey-rack .rack-tile .nt").first().boundingBox(); const z = await p.locator(".ok-discard-zone").boundingBox();
        await p.mouse.move(tb.x + tb.width / 2, tb.y + tb.height / 2); await p.mouse.down();
        await p.mouse.move(tb.x + 30, tb.y - 30, { steps: 4 }); await p.mouse.move(z.x + z.width / 2, z.y + z.height / 2, { steps: 6 }); await p.mouse.up(); await W(p, 300);
        if ((await p.locator(".okey-rack .nt").count()) === n0 - 1) moved++;
      }
      check(`${nm}: taş çekip sürükleyerek atılır (üç tur)`, moved >= 2, `${moved}`);
      // Masadan ayrılan yenilmiş sayılır
      const st0 = await p.evaluate(() => JSON.parse(localStorage.getItem("wordokey.stats") || "{}"));
      await p.locator(".numokey-game .ct-leave").tap(); await W(p, 300);
      await p.locator(".quit-modal .danger").tap(); await W(p, 500);
      const st1 = await p.evaluate(() => JSON.parse(localStorage.getItem("wordokey.stats") || "{}"));
      const k = key === "wordokey.numokey" ? "okeyn" : "okey101";
      check(`${nm}: masadan ayrılınca yenilgi profile işlenir`, (st1.gamesLost ?? 0) === (st0.gamesLost ?? 0) + 1 && (st1.byGame?.[k] ?? 0) === (st0.byGame?.[k] ?? 0) + 1 && (await p.locator(".hub").count()) > 0, JSON.stringify({ st0, st1 }).slice(0, 200));
      // Kazanınca ödül (giriş × 4 = 4.000) kumbaraya bir kez eklenir; profile galibiyet işlenir
      {
        const won = { ...s0, settled: false, payout: undefined, state: { ...s0.state, seed: s0.state.seed + 777, phase: "over", winner: 0, reason: "finish" } };
        await p.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [key, won]);
        await toHub(p);
        const b1 = await bal(p), w0 = await p.evaluate(() => JSON.parse(localStorage.getItem("wordokey.stats") || "{}").gamesWon ?? 0);
        await p.locator(hub).tap(); await W(p, 900);
        const b2 = await bal(p), w1 = await p.evaluate(() => JSON.parse(localStorage.getItem("wordokey.stats") || "{}").gamesWon ?? 0);
        check(`${nm}: kazanınca 4.000 çip (giriş × 4) kumbaraya eklenir, galibiyet işlenir`, (await p.locator(".numokey-over").count()) === 1 && b2 - b1 === 4000 && w1 === w0 + 1, JSON.stringify({ b1, b2, w0, w1 }));
        await toHub(p); await p.locator(hub).tap(); await W(p, 600);
        check(`${nm}: ödül ikinci kez verilmez (sayfa yeniden açılınca)`, (await bal(p)) === b2, `${await bal(p)}`);
        await p.evaluate((k) => localStorage.removeItem(k), key);
      }
    }
    // İzle Kazan: düğmede +50 ve kalan hak (bugün 2 izlenmiş: 3/5; dün izlenenler sayılmaz)
    {
      const today = new Date().toISOString().slice(0, 10);
      for (const [day, used, left] of [[today, 2, 3], ["2020-01-01", 5, 5]]) {
        await p.evaluate(([d, u]) => { const w = JSON.parse(localStorage.getItem("cinali.wallet") || "{}"); localStorage.setItem("cinali.wallet", JSON.stringify({ ...w, adsDay: d, adsToday: u })); }, [day, used]);
        await toHub(p);
        await p.locator(".hub-me .hub-rate").first().tap(); await W(p, 500); // İzle Kazan profil penceresinde
        const txt = (await p.locator(".profile-modal .ad-btn small").first().innerText().catch(() => "")).replace(/\s+/g, " ");
        check(`İzle Kazan düğmesi (profil penceresi): +50 · ${left}/5 (${day === today ? "bugün 2 izlendi" : "eski gün sayılmaz"})`, txt === `+50 · ${left}/5`, txt);
      }
    }
    // Mağaza: 6 paket, rozetler ve indirimler; satış koşulları onaylanmadan satın alınmaz; yayın öncesi "Yakında"
    {
      await toHub(p);
      await p.evaluate(() => sessionStorage.removeItem("wordokey.salesConsent"));
      await p.locator(".shop-top").tap(); await W(p, 400);
      const packs = await p.locator(".packs .pack").evaluateAll((ps) => ps.map((x) => ({ t: x.textContent.replace(/\s+/g, " ").trim(), dis: x.querySelector("button").disabled })));
      check("Mağaza: 6 paket (1.000 – 100.000 çip), 5.000 popüler, 100.000 en iyi fiyat · %50", packs.length === 6 && ["1.000", "5.000", "15.000", "30.000", "50.000", "100.000"].every((n, i) => packs[i].t.includes(n)) && /popüler/i.test(packs[1].t) && /%50/.test(packs[5].t) && /%43/.test(packs[4].t), JSON.stringify(packs.map((x) => x.t)));
      check("Mağaza: satış koşulları onaylanmadan satın alma düğmeleri kapalı", packs.every((x) => x.dis));
      await p.locator(".purchase-consent input[type=checkbox]").check(); await W(p, 200);
      const after = await p.locator(".packs .pack button").evaluateAll((bs) => bs.map((b) => ({ t: b.textContent.trim(), dis: b.disabled })));
      const testStore = !(await p.locator(".test-banner").count()) ? false : true;
      check("Mağaza: onaydan sonra düğmeler fiyatla açılır (test mağazası) ya da 'Yakında' yazar (mağaza bağlanmadı)", testStore ? after.every((x) => !x.dis && /₺/.test(x.t)) : after.every((x) => x.dis && /Yakında/.test(x.t)), JSON.stringify(after));
      if (testStore) {
        const m0 = await bal(p);
        await p.locator(".packs .pack button").first().tap(); await W(p, 1200);
        check("Mağaza (test mağazası): 1.000 çip alınınca kumbaraya eklenir", (await bal(p)) - m0 === 1000, `${m0} → ${await bal(p)}`);
      }
      await p.locator(".page .link").first().tap(); await W(p, 300);
    }
    check("Okey testinde tarayıcı hatası yok", !p.errors.length, p.errors.slice(0, 2).join(" | "));
    // Uzay ve Çiftetelli 'Arkadaşla oyna': diğer masalardaki gibi 2 kişilik özel oda
    for (const [btn, key, nm] of [[".uzay-duel-row", "wordokey.uzay", "Uzay"], [".ciftetelli-hub", "wordokey.cifte", "Çiftetelli"]]) {
      await toHub(p);
      await p.evaluate((k) => localStorage.removeItem(k), key);
      await p.locator(btn).tap(); await W(p, 400);
      await p.locator(".duel-intro-ok").waitFor({ timeout: 2000 }).catch(() => {});
      if (await p.locator(".duel-intro-ok").count()) { await p.locator(".duel-intro-ok").tap(); await W(p, 200); }
      const note = await p.locator(".sosyete-friend-note").innerText();
      const stakes = (await p.locator(".room-stake button").allInnerTexts()).map((x) => x.replace(/\s+/g, " ").trim());
      check(`${nm} masa ücretleri 100 / 250 (iki masa)`, JSON.stringify(stakes.map((x) => x.replace(/[^0-9.→ ]/g, "").trim().split(" ")[0])) === JSON.stringify(["100", "250"]), stakes.join(" | "));
      await p.locator(".room-stake button").first().tap();
      await p.locator(".sosyete-friend").tap(); await W(p, 500);
      const room = await p.evaluate(() => ({ invite: document.querySelectorAll(".invite-seat:not(.empty-seat)").length, empty: document.querySelectorAll(".empty-seat").length }));
      check(`${nm} 'Arkadaşla oyna': 2 kişilik özel oda (tek davet koltuğu)`, note.includes("2 kişilik") && room.invite === 1 && room.empty === 0, `${note} ${JSON.stringify(room)}`);
      const wait = await p.locator(".lobby-panel").innerText();
      check(`${nm} özel oda: bekleme süresi 38 saniye`, /3[78] saniye/.test(wait), wait.replace(/\s+/g, " ").slice(0, 120));
      await p.locator(".lobby-panel .primary").tap(); await W(p, 800);
      const g = JSON.parse(await p.evaluate((k) => localStorage.getItem(k), key) || "null");
      const ui = await p.evaluate(() => ({ left: document.querySelectorAll(".ct-seat.ct-left").length, right: document.querySelectorAll(".ct-seat.ct-right").length }));
      check(`${nm} özel oda: 2 oyunculu oyun başladı, ödül giriş × 2`, g?.state.players.length === 2 && g.prize === g.entry * 2 && ui.left === 0 && ui.right === 0, JSON.stringify({ n: g?.state.players.length, entry: g?.entry, prize: g?.prize, ui }));
      await p.evaluate((k) => localStorage.removeItem(k), key);
    }
    // Uzay ve Çiftetelli: oyun bitince 9 sn sayaç, masadan ayrılmazsa aynı girişle yeni oyun
    for (const [btn, key, nm] of [[".uzay-duel-row", "wordokey.uzay", "Uzay"], [".ciftetelli-hub", "wordokey.cifte", "Çiftetelli"]]) {
      await toHub(p);
      await p.locator(btn).tap(); await W(p, 400);
      await p.locator(".duel-intro-ok").waitFor({ timeout: 2000 }).catch(() => {});
      if (await p.locator(".duel-intro-ok").count()) { await p.locator(".duel-intro-ok").tap(); await W(p, 200); }
      await p.locator(".room-stake button").first().tap();
      await p.locator(".sosyete-sit").tap(); await W(p, 800);
      {
        const lb = await p.evaluate(() => ({ seats: document.querySelectorAll(".lobby-felt .empty-seat").length, text: document.querySelector(".lobby-panel")?.textContent ?? "" }));
        check(`${nm} Otur: önce bekleme masası (1 boş koltuk, 38 sn sonra bilgisayar oturur)`, lb.seats === 1 && /3[78] saniye/.test(lb.text), JSON.stringify(lb).slice(0, 160));
      }
      await p.locator(".lobby-panel .primary").tap(); await W(p, 600);
      const realKey = await p.evaluate((k) => Object.keys(localStorage).find((x) => x === k) || Object.keys(localStorage).find((x) => /uzay|cift/i.test(x) && !/Stake|Intro/i.test(x) && localStorage.getItem(x)?.includes('"state"')), key);
      const s0 = JSON.parse(await p.evaluate((k) => localStorage.getItem(k), realKey));
      await p.evaluate((k) => { const s = JSON.parse(localStorage.getItem(k)); s.state.phase = "over"; s.state.winner = 1; localStorage.setItem(k, JSON.stringify(s)); const _set = Storage.prototype.setItem, _rm = Storage.prototype.removeItem; Storage.prototype.setItem = function (x, v) { if (x !== k) _set.call(this, x, v); }; Storage.prototype.removeItem = function (x) { if (x !== k) _rm.call(this, x); }; }, realKey);
      await toHub(p);
      await p.locator(btn).tap(); await W(p, 800);
      const bEnd = await bal(p);
      check(`${nm} oyun sonu: Tekrar oyna · Menü ve 9 sn sayaç`, (await p.locator(".ct-over .ct-again").count()) === 1 && (await p.locator(".ct-over .next-auto").count()) === 1, await p.locator(".ct-over .next-auto").innerText().catch(() => "sayaç yok"));
      await W(p, 10000);
      const s1 = JSON.parse(await p.evaluate((k) => localStorage.getItem(k), realKey));
      check(`${nm}: 9 sn sonra aynı girişle yeni oyun kendiliğinden başladı`, !!s1 && s1.state.phase !== "over" && s1.entry === s0.entry && (await p.locator(".ct-over").count()) === 0 && (await bal(p)) === bEnd - s0.entry, `${realKey} · ${bEnd} → ${await bal(p)}`);
    }
    check("Uzay/Çiftetelli sayaç testinde tarayıcı hatası yok", !p.errors.length, p.errors.slice(0, 2).join(" | "));
    await p.context().close();
  }
  }

  if (want("2b")) {
  console.log("\n== 2b. Fifty Cent baştan sona gerçek oyun (100, 500, 5.000)");
  for (const [i, entry, prize] of [[0, 100, 400], [1, 500, 2000], [2, 5000, 20000]]) {
    const p = await fresh(browser, "Pixel 7 landscape", { balance: 25000 });
    await TABLES.find((x) => x.name === `Fifty Cent ${entry}`).open(p); await W(p, 1000);
    const b1 = await bal(p);
    check(`Fifty Cent ${entry}: giriş ${entry} alındı, 4 kişilik, kayıtta fiyat ${entry} → ${prize}`, b1 === 25000 - entry && (await game(p))?.state.players.length === 4 && (await game(p))?.entry === entry && (await game(p))?.prize === prize);
    await p.evaluate(() => { const g = JSON.parse(localStorage.getItem("cinali.game")); g.state.players[0].isBot = true; localStorage.setItem("cinali.game", JSON.stringify(g)); const _set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k !== "cinali.game") _set.call(this, k, v); }; });
    await p.reload(); await W(p, 600); if (await p.locator(".splash-hit").count()) await p.locator(".splash-hit").tap(); await W(p, 400);
    await p.locator(".hub-right .primary.big").first().tap();
    let g;
    for (let k = 0; k < 600; k++) { await W(p, 250); g = await game(p); if (g?.state.phase === "gameOver" && g.settled) break; }
    const tot = g.state.history.reduce((a, h) => a.map((x, j) => x + h[j]), g.state.players.map(() => 0));
    const carry = !!g.carry;
    const expected = carry ? 0 : (g.state.lastResult?.winner === 0 ? prize : 0) + topBonus(g, prize);
    await W(p, 600);
    check(`Fifty Cent ${entry}: oyun bitti ve doğru ödendi`, g.state.phase === "gameOver" && (await bal(p)) === b1 + expected, `bitiren ${g.state.lastResult?.winner ?? "yok"}, puanlar ${tot.join("/")}, ödeme ${(await bal(p)) - b1}${carry ? " (kimse bitiremedi: ücret devreder)" : ""}`);
    check(`Fifty Cent ${entry}: oyunda en az 3 harf kuralı (iki harfli kelime yok)`, g.state.minWord === 3);
    check(`Fifty Cent ${entry}: tarayıcı hatası yok`, !p.errors.length, p.errors.slice(0, 2).join(" | "));
    await p.context().close();
  }
  {
    // Fiyat değişmeden önce başlamış Fifty Cent oyunu (250'lik, kayıtta fiyat yok) eski fiyatla biter: 500 ödül
    const p = await fresh(browser, "Pixel 7 landscape");
    await TABLES.find((x) => x.name === "Fifty Cent 500").open(p); await W(p, 1000);
    const b1 = await bal(p);
    await p.evaluate(() => { const g = JSON.parse(localStorage.getItem("cinali.game")); delete g.entry; delete g.prize; g.state.history = [g.state.players.map((_, i) => (i === 0 ? 150 : 20))]; g.state.results = [{ winner: 0, colorWin: null }]; g.state.phase = "gameOver"; g.state.handNo = g.state.totalHands; localStorage.setItem("cinali.game", JSON.stringify(g)); const _set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k !== "cinali.game") _set.call(this, k, v); }; });
    await p.reload(); await W(p, 600); if (await p.locator(".splash-hit").count()) await p.locator(".splash-hit").tap(); await W(p, 400);
    check("güncellemeden önce başlamış Fifty Cent (250) oyunu eski fiyatla ödenir (500)", (await bal(p)) - b1 === 500, `ödeme ${(await bal(p)) - b1}`);
    await p.context().close();
  }
  }

  if (want("3") || want("3b")) {
  console.log("\n== 3. Bütün diller ve ekran boyutları: ekranlar açılıyor, üst çubuk taşmıyor");
  // 3: ilk iki ekran, 3b: son iki ekran (CI'da ayrı parçalarda aynı anda)
  const DEV3 = ["Pixel 7 landscape", "iPhone SE landscape", "Galaxy S8 landscape", "iPad Mini landscape"];
  for (const device of [...(want("3") ? DEV3.slice(0, 2) : []), ...(want("3b") ? DEV3.slice(2) : [])]) {
    for (const lang of LANGS) {
      const p = await fresh(browser, device, { lang });
      const k = `${device.split(" ")[0]}/${lang}`;
      try {
        for (const [sel, name] of [[".profile-chip", "profil"], [".shop-top", "mağaza"]]) {
          await p.locator(sel).tap(); await W(p, 300);
          if (name === "profil") { await p.locator(".profile-actions .profile-settings-btn").tap(); await W(p, 200); await p.locator(".profile-close").tap(); }
          else await p.locator(".page .link").first().tap();
          await W(p, 300);
        }
        await TABLES[0].open(p); await W(p, 1200);
        const o4 = await topbarOverlaps(p);
        await p.locator(".quit-btn").tap(); await W(p, 300); await p.locator(".quit-modal button.danger").tap(); await W(p, 600);
        await TABLES.find((x) => x.name === "Fifty Cent 100").open(p); await W(p, 1200);
        const o2 = await topbarOverlaps(p);
        await p.locator(".chat-room-btn").tap(); await W(p, 300);
        check(`${k}: üst çubuk düzgün (Çayhane ve Fifty Cent)`, o4 === 0 && o2 === 0, `çakışma ${o4}/${o2}`);
      } catch (e) {
        // Hangi öğede takıldığı da yazılsın (Playwright çağrı günlüğünden)
        const where = (e.message.match(/waiting for (locator\([^\n]*\))/) || [])[1] || "";
        const sel = (where.match(/locator\('([^']*)'\)(?:\.nth\((\d+)\))?/) || []);
        const diag = sel[1] ? await p.evaluate(([q, n]) => { const el = document.querySelectorAll(q)[n]; if (!el) return "öğe yok"; const r = el.getBoundingClientRect(); const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return `yer ${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}, ekran ${innerWidth}x${innerHeight}, üstteki: ${t ? t.tagName + "." + t.className : "yok"}`; }, [sel[1], Number(sel[2] || 0)]).catch(() => "") : "";
        check(`${k}: ekran akışı`, false, e.message.split("\n")[0] + (where ? " @ " + where : "") + (diag ? " — " + diag : ""));
      }
      check(`${k}: tarayıcı hatası yok`, !p.errors.length, p.errors.slice(0, 2).join(" | "));
      await p.context().close();
    }
  }
  }

  if (want("4")) {
  console.log("\n== 4. Ayarlar, ad değiştirme, yaş kapısı, geri tuşu");
  {
    const p = await fresh(browser, "Pixel 7 landscape");
    await p.locator(".profile-chip").tap(); await W(p, 300);
    await p.locator(".name-btn").tap(); await p.locator(".name-edit input").fill("Deneme"); await p.locator(".name-edit button").tap(); await W(p, 200);
    check("profilde ad değişir ve kaydedilir", JSON.parse(await p.evaluate(() => localStorage.getItem("cinali.settings"))).name === "Deneme");
    await p.locator(".name-btn").tap(); await p.locator(".name-edit input").fill("0532123456"); await p.locator(".name-edit button").tap(); await W(p, 200);
    const nn = (await p.locator(".name-note").textContent().catch(() => "")) || "";
    check("telefon numarası ad olamaz: eski ad geri gelir, uyarı çıkar", JSON.parse(await p.evaluate(() => localStorage.getItem("cinali.settings"))).name === "Deneme" && /Telefon/.test(nn), nn);
    {
      // Sahip modu: sürüm yazısına 7 dokunuş açar; açıkken 7 dokunuş onay ister (Vazgeç: açık kalır)
      const q = await fresh(browser, "Pixel 7 landscape");
      const taps = async () => { for (let k = 0; k < 7; k++) await q.locator("p.legal").click(); await W(q, 300); };
      await taps();
      const on1 = await q.evaluate(() => localStorage.getItem("wordokey.owner")) === "1" && /Sahip modu/.test(await q.locator("p.legal").textContent());
      q.once("dialog", (d) => d.dismiss()); await taps();
      const stay = await q.evaluate(() => localStorage.getItem("wordokey.owner")) === "1" && /Sahip modu/.test(await q.locator("p.legal").textContent());
      q.once("dialog", (d) => d.accept()); await taps();
      const off = !(await q.evaluate(() => localStorage.getItem("wordokey.owner"))) && !/Sahip modu/.test(await q.locator("p.legal").textContent());
      check("sahip modu: 7 dokunuş açar (Yönetici paneli profilde); kapatmak onay ister, Vazgeç'te açık kalır", on1 && stay && off, JSON.stringify({ on1, stay, off }));
      await q.context().close();
    }
    await p.locator(".profile-actions .profile-settings-btn").tap(); await W(p, 200);
    await p.locator(".settings-list .switch").nth(2).tap(); await W(p, 200);
    check("ayar anahtarı kaydedilir (oyun sesleri); bildirimler var, sohbet anahtarları yok", (await p.locator(".settings-list .switch").count()) === 4 && JSON.parse(await p.evaluate(() => localStorage.getItem("cinali.settings"))).sound === true);
    check("profil kartının altında Profil (solda ilk) ve Şikayet / Öneri", (await p.locator(".profile-actions button").first().getAttribute("class")).includes("profile-summary-btn") && (await p.locator(".profile-actions .profile-feedback-btn").count()) === 1);
    await p.locator(".profile-close").tap(); await W(p, 300);
    // Akış: ana ekranda yan yana Akış (Paylaşımlarım) ve Ana akış; yazı paylaşılır, küfürlü yazı paylaşılmaz, yorum yapılır
    await p.locator(".leader-feed-mine").tap(); await W(p, 300);
    check("Akış düğmesi Paylaşımlarım'ı açar", (await p.locator(".feed-me").count()) === 1);
    check("kendi kartımda logo (tek satır WORD UZAY, altında ortada Cin Ali taşı, OKEY yazısı yok, karta sığar) ve altında, fotoğrafın üstünde adım", (await p.locator(".feed-me .feed-me-name").innerText()) === "Deneme" && await p.evaluate(() => document.querySelector(".feed-me .feed-me-name").getBoundingClientRect().bottom <= document.querySelector(".feed-me .feed-card-photo").getBoundingClientRect().top) && (await p.locator(".feed-me .brand-md .brand-row .brand-tile").count()) === 8 && (await p.locator(".feed-me .brand-md .brand-sub").count()) === 0 && await p.evaluate(() => { const c = document.querySelector(".feed-me").getBoundingClientRect(), l = document.querySelector(".feed-me .brand-row").getBoundingClientRect(), o = document.querySelector(".feed-me .brand-cin-only .brand-cinali").getBoundingClientRect(); return l.left >= c.left && l.right <= c.right && o.top >= l.bottom - 2 && Math.abs((o.left + o.right) / 2 - (l.left + l.right) / 2) < 3; }));
    {
      // Profilini paylaş: Paylaş'ın altında tam genişlik; paylaşım menüsü yoksa kart resmi (PNG) indirilir
      const sp = p.locator(".feed-share-profile");
      // Profiline bakanlar kaldırıldı (kullanıcının isteği, Aralık 2026)
      const full = await p.evaluate(() => { const b = document.querySelector(".feed-share-profile")?.getBoundingClientRect(), c = document.querySelector(".feed-me")?.getBoundingClientRect(); return !!b && !!c && b.width >= c.width - 30 && !document.querySelector(".feed-views-btn"); });
      const dl = p.waitForEvent("download", { timeout: 8000 }).catch(() => null);
      await sp.tap();
      const d = await dl;
      const path = d && await d.path();
      const png = path ? require("fs").readFileSync(path) : null;
      if (png && process.env.PROFILE_CARD_OUT) require("fs").writeFileSync(process.env.PROFILE_CARD_OUT, png);
      await p.locator(".feed-note").waitFor({ timeout: 3000 }).catch(() => {});
      const noted = await p.locator(".feed-note").count();
      check("Profilini paylaş kart genişliğinde (Profiline bakanlar yok); kart resmi oluşur (1080×1460 PNG) ve bilgi notu çıkar", (await sp.count()) === 1 && full && !!png && png.readUInt32BE(16) === 1080 && png.readUInt32BE(20) === 1460 && noted === 1, d ? d.suggestedFilename() : "indirme yok");
      if (noted) await p.locator(".feed-note button.primary").tap();
      await W(p, 200);
      // Profilini paylaş'ın altında yan yana Aktif oyunlarım ve Biten oyunlarım (çevrimdışı: bilgi notu)
      const gr = await p.evaluate(() => { const a = document.querySelector(".feed-games-active")?.getBoundingClientRect(), d = document.querySelector(".feed-games-done")?.getBoundingClientRect(), s = document.querySelector(".feed-share-profile")?.getBoundingClientRect(); const r = document.querySelector(".feed-reqs-btn")?.getBoundingClientRect(); return !!a && !!d && !!s && !!r && Math.abs(a.top - d.top) < 2 && d.left > a.right && r.top >= a.bottom && s.top >= r.bottom; });
      await p.locator(".feed-games-done").tap();
      await p.locator(".feed-note").waitFor({ timeout: 3000 }).catch(() => {});
      check("Sıra: en üstte yan yana Aktif / Biten oyunlarım, altında Oyun istekleri, Profilini paylaş; çevrimdışı bilgi notu çıkar", gr && /Aktif oyunlarım/.test(await p.locator(".feed-games-active").innerText()) && /Biten oyunlarım/.test(await p.locator(".feed-games-done").innerText()) && /çevrimiçi oyun açılınca/.test(await p.locator(".feed-note").innerText()));
      if (await p.locator(".feed-note").count()) await p.locator(".feed-note button.primary").tap();
      await W(p, 200);
      // Altında tam genişlik Oyun istekleri (çevrimdışı: bilgi notu)
      const rq = await p.evaluate(() => { const r = document.querySelector(".feed-reqs-btn")?.getBoundingClientRect(), a = document.querySelector(".feed-games-active")?.getBoundingClientRect(), s = document.querySelector(".feed-share-profile")?.getBoundingClientRect(); return !!r && !!a && !!s && r.top >= a.bottom && Math.abs(r.width - s.width) < 2; });
      await p.locator(".feed-reqs-btn").tap();
      await p.locator(".feed-note").waitFor({ timeout: 3000 }).catch(() => {});
      check("Aktif / Biten oyunlarım'ın altında tam genişlik Oyun istekleri; çevrimdışı bilgi notu çıkar", rq && /Oyun istekleri/.test(await p.locator(".feed-reqs-btn").innerText()) && /çevrimiçi oyun açılınca/.test(await p.locator(".feed-note").innerText()));
      if (await p.locator(".feed-note").count()) await p.locator(".feed-note button.primary").tap();
      await W(p, 200);
    }
    check("çevrimdışıyken de Takipçiler / Takip görünür (0 / 0)", /^0\s*Takipçiler\s*0\s*Takip$/.test((await p.locator(".feed-followers").innerText()).trim()));
    await p.locator(".feed-follow-followers").tap();
    await p.locator(".feed-follow-modal .feed-empty").waitFor({ timeout: 5000 }).catch(() => {});
    check("çevrimdışıyken Takipçiler listesi açılır ve bilgi notu gösterir", (await p.locator(".feed-follow-modal .feed-empty").count()) === 1, await p.locator(".feed-follow-modal").count() + " pencere");
    await p.locator(".feed-follow-modal .profile-close").tap();
    await p.locator(".feed-compose textarea").fill("Benimle 10.000'lik düello isteyen yorum yazsın"); await p.locator(".feed-compose .feed-share-btn").tap(); await W(p, 200);
    await p.locator(".feed-compose textarea").fill("amk"); await p.locator(".feed-compose .feed-share-btn").tap(); await W(p, 200);
    const blocked = await p.locator(".feed-compose .feed-err").count();
    await p.locator(".feed-post .feed-actions button").nth(1).tap(); await p.locator(".feed-c-form input").fill("Ben varım"); await p.locator(".feed-c-form button").tap(); await W(p, 200);
    check("Akış: paylaşım ve yorum görünür, küfürlü yazı paylaşılmaz", (await p.locator(".feed-post").count()) === 1 && blocked === 1 && (await p.locator(".feed-c").count()) === 1);
    // 18 yaş altı: yorum alanı yerine bilgi notu; beğeni düğmesi duruyor (kullanıcının kararı, 25.12.2026)
    await p.evaluate(() => localStorage.setItem("wordokey.birthYear", String(new Date().getFullYear() - 16)));
    await p.locator(".feed-post .feed-actions button").nth(1).tap(); await W(p, 100); await p.locator(".feed-post .feed-actions button").nth(1).tap(); await W(p, 150);
    check("Akış: 18 yaş altı yorum yazamaz (bilgi notu), beğenebilir", (await p.locator(".feed-c-form").count()) === 0 && (await p.locator(".feed-c-adult").count()) === 1 && (await p.locator(".feed-post .feed-actions button").first().isEnabled()));
    await p.evaluate(() => localStorage.setItem("wordokey.birthYear", "1980"));
    await p.locator(".feed-post .feed-actions button").nth(1).tap(); await W(p, 100); await p.locator(".feed-post .feed-actions button").nth(1).tap(); await W(p, 150);
    check("Akış: 18 yaş ve üstü yine yorum yazabilir", (await p.locator(".feed-c-form").count()) === 1);
    // +18 yazı paylaşılmaz; "Kart paylaş" (eski Özel düğmesinin yerinde) başarı tablosunun resmini paylaşır
    check("paylaşım kutusunda Yazıyor ve Kart paylaş düğmeleri yok (kullanıcının isteği)", (await p.locator(".feed-compose .feed-kinds, .feed-compose .feed-card-btn, .feed-compose button[role=tab]").count()) === 0);
    await p.locator(".feed-compose textarea").fill("+18 sohbet isteyen yazsın"); await p.locator(".feed-compose .feed-share-btn").tap(); await W(p, 200);
    check("+18 yazı paylaşılmaz", /\+18/.test(await p.locator(".feed-compose .feed-err").innerText()) && (await p.locator(".feed-post").count()) === 1);
    // Resim ekle: resim yazıyla birlikte paylaşılır
    const pic = Buffer.from(await p.evaluate(() => { const c = document.createElement("canvas"); c.width = 600; c.height = 800; const x = c.getContext("2d"); x.fillStyle = "#2e7d32"; x.fillRect(0, 0, 600, 800); x.fillStyle = "#fff"; x.fillRect(100, 100, 400, 200); return c.toDataURL("image/png").split(",")[1]; }), "base64");
    await p.locator(".feed-compose textarea").fill("Başarı tablom");
    await p.locator(".feed-compose input[type=file][accept^=image]").setInputFiles({ name: "resim.png", mimeType: "image/png", buffer: pic });
    await p.locator(".feed-compose-img img").waitFor({ timeout: 60000 }).catch(() => {});
    check("Resim seçilince Paylaş önizlemenin üstünde (tek düğme)", await p.evaluate(() => { const b = document.querySelectorAll(".feed-compose .feed-share-btn"), i = document.querySelector(".feed-compose-img"); return b.length === 1 && !!i && b[0].getBoundingClientRect().bottom <= i.getBoundingClientRect().top + 1; }));
    await p.locator(".feed-compose .feed-share-btn").tap();
    await p.waitForFunction(() => document.querySelectorAll(".feed-post").length === 2, null, { timeout: 60000 }).catch(() => {});
    const card = await p.locator(".feed-post").first().locator("img.feed-img").evaluate((i) => new Promise((ok) => (i.complete ? ok([i.naturalWidth, i.naturalHeight]) : (i.onload = () => ok([i.naturalWidth, i.naturalHeight]))))).catch(() => [0, 0]);
    check("Resim ekle: resim yazıyla birlikte paylaşılır", (await p.locator(".feed-post").count()) === 2 && card[0] > 0 && (await p.locator(".feed-post").first().innerText()).includes("Başarı tablom"), JSON.stringify(card));
    {
      // Paylaşım sonrası "Paylaşıldı" yazısı çıkmaz (kullanıcının isteğiyle yalnızca ses); yeni paylaşım parlar ve ekranda görünür
      await W(p, 900);
      const vis = await p.locator(".feed-post").first().evaluate((el) => { const r = el.getBoundingClientRect(); return { cls: el.classList.contains("feed-post-new"), top: Math.round(r.top), bottom: Math.round(r.bottom), h: innerHeight }; });
      check("paylaşım sonrası 'Paylaşıldı' yazısı çıkmaz; yeni paylaşım parlar ve ekranda görünür", (await p.locator(".feed-note").count()) === 0 && vis.cls && vis.top < vis.h && vis.bottom > 0, JSON.stringify(vis));
    }
    // Akıştaki resme dokununca tam ekran açılır; çift dokunuşla büyür, ✕ ile kapanır
    await p.locator(".feed-post").first().locator("img.feed-img").tap(); await W(p, 200);
    const opened = (await p.locator(".img-viewer img").count()) === 1;
    const box = await p.locator(".img-viewer-stage").boundingBox();
    await p.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); await p.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); await W(p, 150);
    const zoomed = /scale\(2\.5\)/.test((await p.locator(".img-viewer img").getAttribute("style")) || "");
    await p.locator(".img-viewer-x").tap(); await W(p, 150);
    check("Akış: resme dokununca tam ekran açılır, çift dokunuşla büyür, ✕ ile kapanır", opened && zoomed && (await p.locator(".img-viewer").count()) === 0, JSON.stringify({ opened, zoomed }));
    // Kendi paylaşımında "İstek at" yerine Paylaş (kullanıcının isteği, 26.12.2026)
    check("Akış: kendi paylaşımında İstek at yerine Paylaş düğmesi", (await p.locator(".feed-post:not(.feed-power) .feed-share").count()) >= 1 && (await p.locator(".feed-post:not(.feed-power) .feed-req").count()) === 0);
    {
      // İki paylaşımdan önce eskisi, sonra yenisi silinir; silinince "Paylaşım silindi" yazar
      const q = await fresh(browser, "Pixel 7 landscape");
      await q.locator(".leader-feed-mine").tap(); await W(q, 300);
      for (let k = 0; k < 2; k++) { await q.locator(".feed-compose textarea").fill(`Paylaşım ${k + 1}`); await q.locator(".feed-compose .feed-share-btn").tap(); await q.waitForFunction((n) => document.querySelectorAll(".feed-post").length === n, k + 1, { timeout: 8000 }).catch(() => {}); await W(q, 300); }
      q.on("dialog", (d) => d.accept());
      const stored = () => q.evaluate(() => JSON.parse(localStorage.getItem("wordokey.feed") || "[]").length);
      await q.locator(".feed-post").last().locator(".feed-del").tap(); await W(q, 400);
      const one = { ui: await q.locator(".feed-post").count(), db: await stored(), note: await q.locator(".feed-note").innerText().catch(() => "") };
      await q.locator(".feed-post").first().locator(".feed-del").tap(); await W(q, 400);
      const zero = { ui: await q.locator(".feed-post").count(), db: await stored() };
      check("Akış: iki paylaşımdan önce eskisi, sonra yenisi silinir; 'Paylaşım silindi' yazar", one.ui === 1 && one.db === 1 && /silindi/.test(one.note) && zero.ui === 0 && zero.db === 0, JSON.stringify({ one, zero }));
      await q.context().close();
    }
    // Kısa video: tarayıcıda üretilen 2 sn'lik 720p WebM seçilir, cihazda 360p'ye küçültülüp denetlenir, kapakla paylaşılır, dokununca oynar
    const webm = Buffer.from(await p.evaluate(async () => {
      const c = document.createElement("canvas"); c.width = 1280; c.height = 720;
      const g = c.getContext("2d"); const rec = new MediaRecorder(c.captureStream(15), { mimeType: "video/webm", videoBitsPerSecond: 8_000_000 });
      const parts = []; rec.ondataavailable = (e) => parts.push(e.data);
      let i = 0; const tick = setInterval(() => { g.fillStyle = `hsl(${(i++ * 20) % 360} 70% 50%)`; g.fillRect(0, 0, 1280, 720); for (let k = 0; k < 4000; k++) { g.fillStyle = `hsl(${Math.random() * 360} 80% 50%)`; g.fillRect(Math.random() * 1280, Math.random() * 720, 12, 12); } }, 60);
      rec.start(); await new Promise((r) => setTimeout(r, 2000)); rec.stop(); await new Promise((r) => (rec.onstop = r)); clearInterval(tick);
      const b = new Uint8Array(await new Blob(parts).arrayBuffer()); let s = ""; for (const x of b) s += String.fromCharCode(x); return btoa(s);
    }), "base64");
    await p.locator(".feed-compose input[type=file][accept^=video]").setInputFiles({ name: "kisa.webm", mimeType: "video/webm", buffer: webm });
    await p.locator(".feed-compose-video").waitFor({ timeout: 30000 }).catch(() => {});
    check("video seçilince denetlenir, kapak ve süre görünür", (await p.locator(".feed-compose-video img").count()) === 1 && /^▶ 0:0[12]$/.test((await p.locator(".feed-compose-video .feed-video-dur").innerText().catch(() => "")).trim()), await p.locator(".feed-compose .feed-err").innerText().catch(() => ""));
    await p.locator(".feed-compose textarea").fill("Kısa bir video"); await p.locator(".feed-compose .feed-share-btn").tap(); await W(p, 500);
    check("videolu paylaşım yayımlanır (kapak ve ▶)", (await p.locator(".feed-post").count()) === 3 && (await p.locator(".feed-post").first().locator(".feed-video-cover .feed-video-play").count()) === 1);
    check("paylaşım tarihi tam görünür (📅 26 Aralık 2026); dokununca tam tarih ve saat", /^📅 \d{1,2} \S+ \d{4}$/.test((await p.locator(".feed-post").first().locator(".feed-time").innerText()).trim()) && await (async () => { await p.locator(".feed-post").first().locator(".feed-time").tap(); const v = (await p.locator(".feed-post").first().locator(".feed-time").innerText()).trim(); await p.locator(".feed-post").first().locator(".feed-time").tap(); return /^📅 \d{1,2} \S+ \d{4} \d{2}:\d{2}$/.test(v); })());
    await p.locator(".feed-post").first().locator(".feed-video-cover").tap();
    await p.locator(".feed-post video.feed-video").waitFor({ timeout: 5000 }).catch(() => {});
    check("dokununca video cihazdan (IndexedDB) oynatılır", /^blob:/.test((await p.locator(".feed-post video.feed-video").getAttribute("src").catch(() => "")) || ""));
    const vw = await p.locator(".feed-post video.feed-video").evaluate((v) => new Promise((ok) => (v.videoWidth ? ok([v.videoWidth, v.videoHeight]) : v.addEventListener("loadedmetadata", () => ok([v.videoWidth, v.videoHeight]))))).catch(() => [0, 0]);
    check("720p video telefonda 360p'ye küçültülür (640 × 360)", vw[0] === 640 && vw[1] === 360, JSON.stringify(vw));
    await p.locator(".feed-compose input[type=file][accept^=video]").setInputFiles({ name: "iki.webm", mimeType: "video/webm", buffer: webm });
    await p.locator(".feed-compose-video").waitFor({ timeout: 30000 }).catch(() => {});
    check("video seçilince kural yazılı (günde 1, 15 sn, 5 MB)", /Günde 1 video.*15 sn.*5 MB/.test(await p.locator(".feed-video-rule").innerText().catch(() => "")));
    await p.locator(".feed-compose .feed-share-btn").tap(); await W(p, 400);
    check("aynı gün ikinci video paylaşılmaz", /Günde en fazla 1 video/.test(await p.locator(".feed-compose .feed-err").innerText().catch(() => "")) && (await p.locator(".feed-post").count()) === 3);
    await p.locator(".feed-compose .feed-img-x").tap();
    // Uzun video (17 sn): önce "Videoyu kırp" ekranı; son 15 saniye seçilir, yalnızca o bölüm hazırlanır
    const long = Buffer.from(await p.evaluate(async () => {
      const c = document.createElement("canvas"); c.width = 160; c.height = 120;
      const g = c.getContext("2d"); const rec = new MediaRecorder(c.captureStream(10), { mimeType: "video/webm" });
      const parts = []; rec.ondataavailable = (e) => parts.push(e.data);
      let i = 0; const tick = setInterval(() => { g.fillStyle = `hsl(${(i++ * 7) % 360} 70% 50%)`; g.fillRect(0, 0, 160, 120); }, 100);
      rec.start(); await new Promise((r) => setTimeout(r, 17000)); rec.stop(); await new Promise((r) => (rec.onstop = r)); clearInterval(tick);
      const b = new Uint8Array(await new Blob(parts).arrayBuffer()); let s = ""; for (const x of b) s += String.fromCharCode(x); return btoa(s);
    }), "base64");
    await p.locator(".feed-compose input[type=file][accept^=video]").setInputFiles({ name: "uzun.webm", mimeType: "video/webm", buffer: long });
    await p.locator(".video-trim-bg").waitFor({ timeout: 10000 }).catch(() => {});
    check("15 sn'den uzun video seçilince Videoyu kırp ekranı açılır (0:00 – 0:15 / 0:17)", (await p.locator(".video-trim-bg").count()) === 1 && /0:00\s*–\s*0:15/.test(await p.locator(".video-trim-sel").innerText().catch(() => "")) && /0:17/.test(await p.locator(".video-trim-times").innerText().catch(() => "")));
    await p.locator(".video-trim-range").fill(await p.locator(".video-trim-range").getAttribute("max")); await W(p, 200);
    check("çubukla bölüm kaydırılır (0:02 – 0:17)", /0:02\s*–\s*0:17/.test(await p.locator(".video-trim-sel").innerText().catch(() => "")));
    await p.locator(".video-trim-apply").tap();
    await p.locator(".feed-compose-video").waitFor({ timeout: 60000 }).catch(() => {});
    check("kırpılan bölüm (15 sn) hazırlanır", (await p.locator(".video-trim-bg").count()) === 0 && /^▶ 0:15$/.test((await p.locator(".feed-compose-video .feed-video-dur").innerText().catch(() => "")).trim()), await p.locator(".feed-compose .feed-err").innerText().catch(() => ""));
    await p.locator(".feed-compose .feed-img-x").tap();
    // Sosyete altındaki oyuncu (10 oyunda 7 galibiyet, %70): video düğmesi kilitli, bilgi notu çıkar
    await p.locator(".feed-close").tap(); await W(p, 200);
    const keepStats = await p.evaluate(() => { const k = localStorage.getItem("wordokey.stats"); localStorage.setItem("wordokey.stats", JSON.stringify({ gamesPlayed: 10, gamesWon: 7, gamesLost: 3 })); return k; });
    await p.locator(".leader-feed-mine").tap(); await W(p, 300);
    await p.locator(".feed-add-video").tap(); await W(p, 200);
    check("Sosyete altındaki oyuncuya video kilitli (🔒, %76 ve 10 oyun şartı yazılı)", (await p.locator(".feed-add-video.feed-locked").count()) === 1 && /Sosyete.*%76.*10 oyun.*%70/.test(await p.locator(".feed-compose .feed-err").innerText().catch(() => "")));
    await p.evaluate((k) => localStorage.setItem("wordokey.stats", k), keepStats);
    await p.locator(".feed-close").tap(); await W(p, 200);
    await p.locator(".leader-feed-mine").tap(); await W(p, 300);
    await p.locator(".feed-close").tap(); await W(p, 300);
    await p.locator(".leader-feed-all").tap(); await W(p, 300);
    check("Ana akış düğmesi genel akışı açar, paylaşımlar orada", (await p.locator(".feed-hero").count()) === 1 && (await p.locator(".feed-post:not(.feed-power)").count()) === 3);
    // Kelimelerin Gücü kartları Ana akışta da: Beğen | Yorum | Paylaş (kullanıcının isteği, 26.12.2026)
    check("Ana akışta Kelimelerin Gücü kartları (Yılmaz Savaş), altında Beğen, Yorum, Paylaş", (await p.locator(".feed-power").count()) >= 1 && (await p.locator(".feed-power").first().locator(".wordnum-social-3 > button").count()) === 3, `${await p.locator(".feed-power").count()}`);
    // Ana akışta da Kelimelerin Gücü resmine dokununca tam ekran büyür (kullanıcının isteği, 29.12.2026)
    await p.locator(".feed-power .feed-img").first().scrollIntoViewIfNeeded(); await p.locator(".feed-power .feed-img").first().tap(); await W(p, 400);
    const fz = await p.locator(".img-viewer img").boundingBox().catch(() => null), fvp = p.viewportSize();
    check("Ana akış: Kelimelerin Gücü resmine dokununca tam ekran büyür", !!fz && (fz.height >= fvp.height * 0.85 || fz.width >= fvp.width * 0.85), JSON.stringify({ fz, fvp }));
    await p.locator(".img-viewer-x").tap(); await W(p, 300);
    check("Ana akış: büyütme ✕ ile kapandı", (await p.locator(".img-viewer").count()) === 0);
    check("Ana akışta üstteki Ana akış düğmesi gizli (zaten bu sayfa); Profilim sayfasında görünür", (await p.locator(".feed-tabs button").count()) === 0);
    check("Ana akışta paylaşım alanı yok (paylaşım yalnızca Akış sayfasında)", (await p.locator(".feed-compose").count()) === 0);
    check("Ana akışın çatısında WORD UZAY OKEY · ANA AKIŞ · KEŞFET yazısı", /WORD UZAY OKEY[\s\S]*ANA AKIŞ · KEŞFET/.test(await p.locator(".feed-hero").innerText().catch(() => "")));
    await p.locator(".feed-mine-tab").tap(); await W(p, 300);
    check("Ana akıştan soldaki Akış düğmesiyle kendi sayfama dönülür", (await p.locator(".feed-me").count()) === 1 && (await p.locator(".feed-mine-tab").getAttribute("aria-selected")) === "true" && (await p.locator(".feed-tabs button").innerText()).includes("Ana akış"));
    await p.locator(".feed-close").tap(); await W(p, 300);
    await p.evaluate(() => window.dispatchEvent(new CustomEvent("wordokey:back"))); await W(p, 200);
    check("menüde geri tuşu kapatma onayı sorar", (await p.locator(".quit-modal").count()) === 1);
    await p.locator(".quit-modal button:not(.danger)").tap();
    await p.evaluate(() => { localStorage.setItem("wordokey.birthYear", "2010"); }); await p.reload(); await W(p, 500); if (await p.locator(".splash-hit").count()) await p.locator(".splash-hit").tap(); await W(p, 400);
    await p.evaluate(() => { localStorage.setItem("wordokey.birthYear", "2016"); localStorage.removeItem("wordokey.account"); sessionStorage.clear(); }); await p.reload(); await W(p, 500);
    await p.locator(".login-guest").tap(); await W(p, 300);
    check("15 yaş altı oyuna giremez", (await p.locator(".age-gate").count()) === 1 && (await p.locator(".hub-right").count()) === 0);
    // 14 yaşındaki oyuncu da giremez (yaş sınırı 15)
    const y14 = new Date().getFullYear() - 14;
    await p.evaluate((y) => { localStorage.setItem("wordokey.birthYear", String(y)); localStorage.removeItem("wordokey.account"); sessionStorage.clear(); }, y14); await p.reload(); await W(p, 500);
    await p.locator(".login-guest").tap(); await W(p, 300);
    check("14 yaşındaki oyuncu da oyuna giremez (sınır 15)", (await p.locator(".age-gate").count()) === 1 && /15/.test(await p.locator(".age-gate").innerText()) && (await p.locator(".hub-right").count()) === 0);
    // Yeni oyuncu: giriş → yaş → Gizlilik Politikası ve Hizmet Şartları onayı → oyun
    await p.evaluate(() => { localStorage.removeItem("wordokey.birthYear"); localStorage.removeItem("wordokey.account"); localStorage.removeItem("wordokey.legalConsent"); sessionStorage.clear(); }); await p.reload(); await W(p, 500);
    await p.locator(".login-guest").tap(); await W(p, 300);
    await p.locator(".age-gate .year-pick").tap(); await W(p, 200);
    check("yaş sorusunda yıl listesi nefti yeşil pencerede açılır (telefonun siyah listesi değil)", (await p.locator(".age-gate select").count()) === 0 && (await p.locator(".year-modal .year-opt").count()) === 100 && (await p.locator(".year-modal").evaluate((e) => getComputedStyle(e).backgroundImage)).includes("rgb(36, 87, 59)"));
    await p.locator(".year-modal .year-opt", { hasText: "1990" }).tap(); await W(p, 200); await p.locator(".age-gate .primary").tap(); await W(p, 300);
    const cg = p.locator(".consent-gate");
    const docs = await cg.locator(".consent-doc").allInnerTexts().catch(() => []);
    check("yaş sorusundan sonra onay paneli açılır: Gizlilik Politikası ve Hizmet Şartları", (await cg.count()) === 1 && docs.length === 2 && /Gizlilik Politikası/.test(docs[0]) && /Hizmet Şartları/.test(docs[1]) && (await p.locator(".hub-right").count()) === 0, docs.join(" | "));
    await cg.locator(".consent-doc").nth(0).tap(); await W(p, 300);
    const lo = await p.locator(".legal-overlay").innerText().catch(() => "");
    check("panelden Gizlilik Politikası metni açılır", /Gizlilik/.test(lo), lo.slice(0, 60).replace(/\n/g, " "));
    await p.locator(".legal-overlay .page-head .link, .legal-overlay button.link").first().tap(); await W(p, 300);
    check("metin kapanınca onay paneli yerinde (kabul edilmeden geçilmez)", (await p.locator(".consent-gate").count()) === 1 && (await p.locator(".hub-right").count()) === 0);
    await p.locator(".consent-cancel").tap(); await W(p, 300);
    check("Vazgeç: oyun açılmaz, giriş ekranında kalır", (await p.locator(".hub-right").count()) === 0 && (await p.locator(".login-guest").count()) === 1 && !(await p.evaluate(() => localStorage.getItem("wordokey.legalConsent"))));
    await p.locator(".login-guest").tap(); await W(p, 300);
    await p.locator(".consent-accept").tap(); await W(p, 700);
    if (await p.locator(".modal .primary").count()) await p.locator(".modal .primary").first().tap().catch(() => {});
    check("'Okudum, kabul ediyorum' → oyun açılır", (await p.locator(".hub-right").count()) === 1);
    await p.evaluate(() => sessionStorage.clear()); await p.reload(); await W(p, 500);
    await p.locator(".splash-hit").tap(); await W(p, 500);
    check("kabul eden oyuncuya onay bir daha sorulmaz", (await p.locator(".consent-gate").count()) === 0 && (await p.locator(".hub-right").count()) === 1);
    check("tarayıcı hatası yok", !p.errors.length, p.errors.slice(0, 2).join(" | "));
  }
  }

  if (want("5") || want("5b") || want("5c") || want("5d")) {
  const half5 = [want("5"), want("5b"), want("5c"), want("5d")];
  console.log("\n== 5. Kelime uzunlukları: 2, 3, 4, 5, 6, 7, 8, 9 harf (2 harf yalnızca Çayhane'de geçerli)");
  {
    const p = await fresh(browser, "Pixel 7 landscape");
    const pick = (n) => TABLES.find((x) => x.name === n);

    const WORDS = [["EK", 20], ["SÜT", 72], ["KUZU", 93], ["KALEM", 52], ["GÜNEŞ", 80], ["ŞİMŞEK", 94], ["BALİNA", 48], ["OKYANUS", 125], ["KİTAPÇI", 86], ["ÖĞRETMEN", 118], ["ÇALIŞKAN", 86], ["GÜLÜMSEME", 141], ["ÇAMAŞIRCI", 91], ["KZAL", null]];
    // İki harfli kelime yalnızca Çayhane masasında geçerli
    const all = [pick("Fifty Cent 100"), pick("Fifty Cent 500"), pick("Fifty Cent 5000"), pick("Çayhane 25"), pick("Çayhane 50"), pick("Çarli 100"), pick("Çarli 250"), pick("Sosyete 100"), pick("Sosyete 1000"), pick("Sosyete 10000")];
    // 5: ilk üç masa, 5b: sonraki dört, 5c: sonraki üç, 5d: son üç (CI'da dört parça aynı anda)
    for (const tb of all.filter((_, i) => half5[i < 3 ? 0 : i < 6 ? 1 : i < 8 ? 2 : 3])) {
      for (const [word, value] of WORDS) {
        // Art arda açılıp bırakılan oyunlar oranı düşürür; Sosyete (%76) şartı için oran yenilenir
        // Kumbara da her masadan önce doldurulur (onlarca giriş ücreti kumbarayı boşaltır)
        await p.evaluate(() => { localStorage.setItem("wordokey.stats", JSON.stringify({ gamesPlayed: 10, gamesWon: 9, gamesLost: 1 })); const w = JSON.parse(localStorage.getItem("cinali.wallet")); w.balance = 50000; localStorage.setItem("cinali.wallet", JSON.stringify(w)); });
        // Uygulama kumbarayı açılışta okur: doldurduktan sonra sayfa yenilenir (toHub)
        await toHub(p);
        await tb.open(p); await W(p, 1500);
        // Sırayı oyuncuya ver, ıstakaya yalnızca bu kelimeyi diz
        await p.evaluate((word) => {
          const g = JSON.parse(localStorage.getItem("cinali.game")); const s = g.state;
          const me = s.players.findIndex((x) => !x.isBot); const tpl = s.players[me].rack.find((x) => x.letter !== null);
          s.players[me].rack = [...word].map((ch, i) => ({ ...tpl, id: 9000 + i, letter: ch }));
          s.current = me; s.phase = "play"; localStorage.setItem("cinali.game", JSON.stringify(g)); const _set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k !== "cinali.game") _set.call(this, k, v); };
        }, word);
        await p.reload(); await W(p, 900);
        if (await p.locator(".splash-hit").count()) { await p.locator(".splash-hit").tap(); await W(p, 400); }
        if (!(await p.locator(".group-chip").count())) { await p.locator(".hub-right button.primary, .hub-right .resume").first().tap().catch(() => {}); await W(p, 1200); }
        const chip = (await p.locator(".group-chip").allInnerTexts()).join(" ");
        const ok = (await p.locator(".group-chip.ok").count()) === 1;
        // İki harfli kelimeler Çayhane ve Çarli'de geçerli; Fifty Cent ve Sosyete'de en az 3 harf (kullanıcı isteği)
        const want = value !== null && !(word.length === 2 && /^(Fifty Cent|Sosyete)/.test(tb.name));
        check(`${tb.name}: ${word} (${word.length} harf) ${want ? "geçerli" : "geçersiz"}`, ok === want && (!want || chip.includes(String(value))), chip);
      }
    }
    check("tarayıcı hatası yok", !p.errors.length, p.errors.slice(0, 2).join(" | "));
  }
  }

  if (want("6")) {
  console.log("\n== 6. Kurallar sayfası: 7 dilde masa/ücret tablosu ve güncel kurallar");
  for (const lang of LANGS) {
    const p = await fresh(browser, "iPhone SE landscape", { lang });
    await p.locator(".rules-top").first().tap(); await W(p, 400);
    const r = await p.evaluate(() => ({ rows: document.querySelectorAll(".fee-table tbody tr").length, items: document.querySelectorAll("ol.rules li").length, hscroll: document.documentElement.scrollWidth > innerWidth + 2, raw: /\{[a-z]+\}/.test(document.body.innerText), w101: /Word 101/.test(document.querySelector("ol.rules").innerText), okey: /101 Okey/.test(document.querySelector("ol.rules").innerText) }));
    await p.locator(".link").first().tap(); await W(p, 300);
    const kb = await p.evaluate(() => { const el = document.querySelector(".kumbara-balance"); return { icon: !!el?.querySelector(".kumbara-icon"), label: el?.querySelector(".kumbara-label")?.textContent ?? "" }; });
    const KB = { tr: "Kumbara", en: "Money box", de: "Spardose", fr: "Tirelire", es: "Hucha", it: "Salvadanaio", pt: "Cofrinho" };
    check(`Menü (${lang}): çipler kumbarada — resim ve "${KB[lang]}" yazısı`, kb.icon && kb.label === KB[lang], JSON.stringify(kb));
    check(`Kurallar (${lang}): 33 madde (Word Okey, Uzay, Çiftetelli, Pişti, Tavla, Batak, Okey, 101 Okey; Word 101 maddeleri yok), 23 satırlık masa tablosu (10 Word Okey + 2 Uzay + 2 Çiftetelli + 1 Pişti + 1 Tavla + 1 Batak + 3 Okey + 3 101 Okey), taşma yok`, r.rows === 23 && r.items === 33 && !r.hscroll && !r.raw && !r.w101 && r.okey, JSON.stringify(r));
    await p.context().close();
  }
  }

  if (want("7")) {
  console.log("\n== 7. Sosyete giriş şartı: başarı oranı en az %76 (7 dil)");
  for (const lang of LANGS) {
    // %75 (4 oyunda 3): giriş engellenir, neden yazılır, çip alınmaz
    const p = await fresh(browser, "Pixel 7 landscape", { lang, played: 4, won: 3 });
    const b0 = await bal(p);
    await p.locator(".usta-hub").tap(); await W(p, 400);
    const blocked = await p.evaluate(() => ({ sit: !!document.querySelector(".sosyete-sit"), text: document.querySelector(".rate-block")?.textContent ?? "" }));
    check(`Sosyete (${lang}) %75: oturma düğmesi yok, uyarı yazısı var (%76 ve %75 yazıyor)`, !blocked.sit && blocked.text.includes("76") && blocked.text.includes("75"), blocked.text.slice(0, 90));
    // Masalar sayfası gibi başka yoldan oturmaya çalışınca da engellenir
    await p.locator(".leave-round").tap(); await W(p, 300);
    check(`Sosyete (${lang}) %75: oyun açılmadı, çip alınmadı`, !(await game(p)) && (await bal(p)) === b0);
    await p.context().close();
    // %76 (25 oyunda 19): oturabilir
    const q = await fresh(browser, "Pixel 7 landscape", { lang, played: 25, won: 19 });
    await q.locator(".usta-hub").tap(); await W(q, 400);
    await q.locator(".sosyete-sit").tap(); await W(q, 400);
    await q.locator(".lobby-panel .primary").tap(); await W(q, 1200);
    const g = await game(q);
    check(`Sosyete (${lang}) %76: oturabilir, oyun başladı`, g?.tableId === "usta" && (await bal(q)) === 50000 - 100, `masa ${g?.tableId}`);
    check(`Sosyete (${lang}): tarayıcı hatası yok`, !q.errors.length && !p.errors.length, [...p.errors, ...q.errors].slice(0, 2).join(" | "));
    await q.context().close();
  }
  {
    // Sosyete "Arkadaşla oyna": Otur'un yanında; davet koltuklu bekleme masasını açar
    for (const d of ["Pixel 7 landscape", "iPhone SE landscape"]) {
      const q = await fresh(browser, d, { played: 25, won: 19 });
      await q.locator(".usta-hub").tap(); await W(q, 400);
      const r = await q.evaluate(() => {
        const a = document.querySelector(".sosyete-sit")?.getBoundingClientRect(), b = document.querySelector(".sosyete-friend")?.getBoundingClientRect();
        return { has: !!a && !!b, text: document.querySelector(".sosyete-friend")?.textContent ?? "", side: a && b ? Math.abs(a.top - b.top) < 4 && a.right <= b.left + 1 : false, fit: b ? b.right <= innerWidth && b.bottom <= innerHeight : false };
      });
      check(`Sosyete (${d}): 'Otur' ve 'Arkadaşla oyna · 2 kişilik özel oda' yan yana, ekrana sığıyor`, r.has && r.side && r.fit && r.text.includes("Arkadaşla oyna") && r.text.includes("2 kişilik özel oda"), JSON.stringify(r));
      await q.locator(".sosyete-friend").tap(); await W(q, 400);
      const inv = await q.locator(".invite-seat").count();
      check(`Sosyete (${d}): arkadaşla oyna → iki kişilik özel oda (1 davet koltuğu)`, inv === 1, `davet koltuğu ${inv}`);
      await q.locator(".lobby-panel .primary").tap(); await W(q, 1200);
      const g = await game(q);
      check(`Sosyete (${d}) arkadaşla: oyun Sosyete Özel masasında, 2 oyuncu, 100 giriş`, g?.tableId === "ustaozel" && g?.state?.players?.length === 2 && (await bal(q)) === 50000 - 100, `masa ${g?.tableId}, oyuncu ${g?.state?.players?.length}`);
      check(`Sosyete (${d}) arkadaşla: tarayıcı hatası yok`, !q.errors.length, q.errors.slice(0, 2).join(" | "));
      await q.context().close();
    }
    // Ana menüde oyun düğmeleri seviye renklerinde: Çayhane turuncu, Çarli sarı, Fifty Cent mavi, Sosyete kırmızı
    {
      const h = await fresh(browser, "Pixel 7 landscape", { played: 10, won: 6 });
      const bg = await h.evaluate(() => Object.fromEntries([".cayhane-hub", ".carli-hub", ".ozel-hub", ".usta-hub", ".close-game"].map((k) => [k, getComputedStyle(document.querySelector(k)).backgroundImage])));
      check("menü düğmeleri: Çayhane turuncu, Çarli sarı, Fifty Cent mavi, Sosyete kırmızı (Oyunu kapat ile aynı ton)",
        bg[".cayhane-hub"].includes("rgb(239, 108, 0)") && bg[".carli-hub"].includes("rgb(245, 197, 24)") && bg[".ozel-hub"].includes("rgb(30, 136, 229)") && bg[".usta-hub"] === bg[".close-game"], JSON.stringify(bg).slice(0, 200));
      await h.context().close();
    }
    // Çarli ve Sosyete düğmelerinde başarı oranı şartı siyah yazıyla (Fifty Cent'teki gibi)
    {
      const h = await fresh(browser, "Pixel 7 landscape");
      const r = await h.evaluate(() => [".carli-hub .tier-rate", ".usta-hub .tier-rate", ".ozel-hub .ozel-rate", ".cayhane-hub .tier-rate"].map((k) => { const e = document.querySelector(k); return e ? [e.textContent, getComputedStyle(e).color] : null; }));
      check("Çayhane, Çarli, Fifty Cent, Sosyete düğmelerinde başarı oranı / Acemi Birliği yerine Kelime Okeyi", r.every((x) => x?.[0] === "Kelime Okeyi") && r.slice(0, 3).every((x) => x?.[1] === "rgb(17, 17, 17)"), JSON.stringify(r));
      await h.context().close();
    }
    // Tavla: tek masa (giriş 100, kazanana 200); zar at, yeşil haneye pul oynat; sonuç profile işlenir
    {
      const q = await fresh(browser, "Pixel 7 landscape", { balance: 1000 });
      check("Tavla düğmesi Pişti'nin yanında; Kelimelerin Kök Değeri sağda Pişti / Tavla'nın altında tek şerit", (await q.locator(".hub-wordnum-split .tavla-hub").count()) === 1 && (await q.locator(".hub-right .hub-kok-row .leader-wordnum").count()) === 1 && (await q.locator(".hub-leaders .leader-wordnum").count()) === 0);
      check("Kök Değeri şeridi ikiye bölündü: solda Batak, sağda Kök Değeri (küçük harf)", await (async () => {
        const row = await q.locator(".hub-kok-row > button").evaluateAll((bs) => bs.map((b) => [b.className, Math.round(b.getBoundingClientRect().left), Math.round(b.getBoundingClientRect().width)]));
        return row.length === 2 && /batak-hub/.test(row[0][0]) && /leader-wordnum/.test(row[1][0]) && row[0][1] < row[1][1] && /Kelimelerin Kök Değeri/.test(await q.locator(".hub-kok-btn").innerText()) && Math.abs(row[0][2] - row[1][2]) <= 4;
      })());
      check("Pişti düğmesinde kupa 1 (A♥) ve sinek 9 (9♣): toplam 19", /A♥/.test(await q.locator(".pisti-hub").innerText()) && /9♣/.test(await q.locator(".pisti-hub").innerText()) && !/J♠/.test(await q.locator(".pisti-hub").innerText()));
      check("Tavla, Pişti, Batak düğmeleri: içi akçaağaç, dış çıta Tavla ve Pişti koyu yeşil, Batak siyah", await q.evaluate(() => [[".tavla-hub", "46, 125, 50"], [".pisti-hub", "46, 125, 50"], [".batak-hub", "58, 58, 58"]].every(([s, c]) => { const e = document.querySelector(s); return getComputedStyle(e).backgroundImage.includes(c) && getComputedStyle(e, "::before").backgroundImage.includes("243, 220, 174"); })));
      await q.evaluate(() => { localStorage.setItem("wordokey.botThinkMs", "60"); localStorage.setItem("wordokey.tavlaIntroHide", '"1"'); });
      await q.locator(".tavla-hub").tap(); await W(q, 400);
      await q.locator(".sosyete-sit").first().tap(); await W(q, 400);
      const bal0 = await q.evaluate(() => JSON.parse(localStorage.getItem("cinali.wallet") || "{}").balance);
      await q.locator(".lobby-info button.primary").first().tap(); await W(q, 900);
      const bal1 = await q.evaluate(() => JSON.parse(localStorage.getItem("cinali.wallet") || "{}").balance);
      check("Tavla: tahta akçaağaç, çıkış düğmesi en sağda", await q.evaluate(() => { const b = getComputedStyle(document.querySelector(".tv-board")).backgroundImage; const x = document.querySelector(".tavla-game .ct-leave").getBoundingClientRect(); return /241, 217, 171/.test(b) && x.right > innerWidth - 60; }));
      check("Tavla masası: 24 hane, 30 pul; girişte 100 çip düşer", (await q.locator(".tv-pt").count()) === 24 && (await q.locator(".tv-pt .tv-chk").count()) === 30 && bal0 - bal1 === 100, `${bal0} → ${bal1}`);
      let moved = false;
      for (let k = 0; k < 30 && !moved; k++) {
        if (await q.locator(".tv-roll").count()) { await q.locator(".tv-roll").tap({ force: true }); await W(q, 300); continue; }
        const src = q.locator(".tv-pt:has(.tv-chk.can)");
        if (await src.count()) {
          // Pulu parmakla tutup yeşil haneye sürükle
          const sb = await src.first().boundingBox();
          const sx = sb.x + sb.width / 2, sy = sb.y + sb.height / 2;
          await q.mouse.move(sx, sy); await q.mouse.down(); await q.mouse.move(sx + 10, sy + 6, { steps: 3 }); await W(q, 100);
          const tg = q.locator(".tv-pt.target, .tv-tray.target");
          if (await tg.count()) {
            const tb = await tg.first().boundingBox();
            await q.mouse.move(tb.x + tb.width / 2, tb.y + tb.height / 2, { steps: 8 }); await W(q, 80);
            await q.mouse.up(); await W(q, 250);
            moved = (await q.locator(".tv-undo:not([disabled])").count()) > 0; continue;
          }
          await q.mouse.up();
        }
        await W(q, 400);
      }
      check("Tavla: hamle süresi 57 sn; sohbet düğmesi üst çubuğun ortasında; seçilebilir pulun halkası yeşil ve kalın", await q.evaluate(() => {
        const c = document.querySelector(".tavla-game .tv-chat button")?.getBoundingClientRect();
        const can = document.querySelector(".tv-chk.can");
        const tm = document.querySelector(".tavla-game .tv-timer");
        return (!tm || /5[0-7]/.test(tm.textContent)) && !!c && Math.abs((c.left + c.right) / 2 - innerWidth / 2) < 30 && (!can || /46, 125, 50\) 0px 0px 0px 5px/.test(getComputedStyle(can).boxShadow));
      }));
      check("Tavla: pul parmakla tutulunca yeşil haneler yanar, yeşil haneye sürüklenip bırakılınca oynanır (Geri al açılır)", moved);
      const st0 = await q.evaluate(() => JSON.parse(localStorage.getItem("wordokey.stats") || "{}"));
      await q.evaluate(() => { const s = JSON.parse(localStorage.getItem("wordokey.tavla")); s.state.phase = "over"; s.state.winner = 0; s.state.off = [15, 3]; localStorage.setItem("wordokey.tavla", JSON.stringify(s)); });
      await q.reload(); await W(q, 1500);
      if (!(await q.locator(".tavla-game").count()) && (await q.locator(".tavla-hub").count())) { await q.locator(".tavla-hub").tap(); await W(q, 800); }
      const st1 = await q.evaluate(() => JSON.parse(localStorage.getItem("wordokey.stats") || "{}"));
      const bal2 = await q.evaluate(() => JSON.parse(localStorage.getItem("cinali.wallet") || "{}").balance);
      check("Tavla kazanınca 200 çip; profile işlenir (oynanan, kazanılan oyun ve kazanılan çip artar; en çok oynanan oyun için sayılır)", bal2 - bal1 === 200 && (st1.gamesPlayed ?? 0) === (st0.gamesPlayed ?? 0) + 1 && (st1.gamesWon ?? 0) === (st0.gamesWon ?? 0) + 1 && (st1.chipsWon ?? 0) === (st0.chipsWon ?? 0) + 200 && (st1.byGame?.tavla ?? 0) === 1, JSON.stringify({ bal1, bal2, st1 }));
      // Oyun bitince yeni oyun kendiliğinden başlamaz, çip düşmez; Menü'ye dönünce yenilgi yazılmaz (kullanıcının isteği, 02.01.2027)
      await W(q, 10500);
      check("Tavla bitince yeni oyun kendiliğinden başlamaz (sayaç yok, çip düşmez)", (await q.locator(".tavla-over .ct-again").count()) === 1 && (await q.locator(".tavla-over .next-auto").count()) === 0 && (await bal(q)) === bal2, `${await bal(q)} / ${bal2}`);
      const lost0 = await q.evaluate(() => JSON.parse(localStorage.getItem("wordokey.stats") || "{}").gamesLost ?? 0);
      await q.locator(".tavla-over .ct-menu").tap(); await W(q, 500);
      check("Tavla bitince Menü: çip ve yenilgi değişmez", (await bal(q)) === bal2 && (await q.evaluate(() => JSON.parse(localStorage.getItem("wordokey.stats") || "{}").gamesLost ?? 0)) === lost0);
      await q.context().close();
    }
    // Batak (4 kişi, ihaleli): tek masa (giriş 100, kazanana 400); ihale, koz, kurala uymayan kâğıt atılamaz, el sonu dökümü
    {
      const q = await fresh(browser, "Pixel 7 landscape", { balance: 1000 });
      await q.evaluate(() => localStorage.setItem("wordokey.chatTerms.batak", "2026-12-01"));
      await q.locator(".batak-hub").tap(); await W(q, 300);
      check("Batak: lobide tek masa 100 → 400, 4 kişi", /4 kişi/.test(await q.locator(".batak-lobby .seat-top").innerText()) && (await q.locator(".batak-lobby .room-stake button").count()) === 1);
      await q.locator(".batak-lobby .sosyete-sit").tap(); await W(q, 200);
      await q.locator("button", { hasText: "Şimdi başlat" }).tap(); await W(q, 400);
      const bal = await q.evaluate(() => JSON.parse(localStorage.getItem("cinali.wallet")).balance);
      check("Batak masası: herkese 13 kâğıt, girişte 100 çip düşer, ihale düğmeleri 4 … 13 ve Pas", (await q.locator(".bk-hand .pc").count()) === 13 && bal === 900
        && (await q.locator(".bk-bids .bk-num").count()) === 10 && (await q.locator(".bk-bids .bk-pass").count()) === 1);
      await q.locator(".bk-bids .bk-num").first().tap(); await W(q, 300);
      // Bilgisayarlar söyler; ihale bizde kalırsa kozu seçeriz
      for (let k = 0; k < 20 && !(await q.locator(".bk-trump").count()); k++) {
        if (await q.locator(".bk-suit").count()) await q.locator(".bk-suit").first().tap();
        await W(q, 150);
      }
      check("Batak: ihale bitince koz üst çubukta görünür", /Koz/.test(await q.locator(".bk-trump").innerText()));
      check("Batak: karşıdaki oyuncu üst çubukta, Koz ile Sohbet'in ortasında, taşma yok", await q.evaluate(() => {
        const r = (sel) => document.querySelector(sel)?.getBoundingClientRect();
        const k = r(".batak-top .bk-trump"), s = r(".batak-top > .bk-seat.bk-top"), c = r(".batak-top .match-chat-btn, .batak-top .chat-btn, .batak-top [class*=chat]");
        const top = document.querySelector(".batak-top");
        return !!k && !!s && !!c && s.left > k.right && s.right < c.left && Math.abs((s.left + s.right) / 2 - (k.right + c.left) / 2) < 12 && top.scrollWidth <= top.clientWidth + 1;
      }));
      check("Batak: eldeki kâğıtlar büyük ve geniş (en az 25 % ekran yüksekliği), 13 kâğıt ekrana sığar", await q.evaluate(() => {
        const cs = [...document.querySelectorAll(".bk-hand .pc")].map((c) => c.getBoundingClientRect());
        const last = cs[cs.length - 1];
        return cs.length === 13 && cs[0].height >= innerHeight * 0.25 && cs[0].left >= 0 && last.right <= innerWidth && document.querySelector(".bk-hand-row").getBoundingClientRect().bottom <= innerHeight + 1;
      }));
      if (process.env.SHOT) await q.screenshot({ path: process.env.SHOT });
      let illegalSeen = false, played = 0, dragged = null, trickBig = null;
      for (let k = 0; k < 400 && !(await q.locator(".batak-hand-end").count()); k++) {
        if (dragged === null && (await q.locator(".bk-card.legal").count())) {
          // Pişti'deki gibi parmakla sürükleyip masanın ortasına bırakınca kâğıt atılır
          const n = await q.locator(".bk-hand .pc").count();
          const b0 = await q.locator(".bk-card.legal").first().boundingBox();
          const tb = await q.locator(".bk-table").boundingBox();
          const sx = b0.x + b0.width / 2, sy = b0.y + b0.height / 2, ex = tb.x + tb.width / 2, ey = tb.y + tb.height / 2;
          await q.mouse.move(sx, sy); await q.mouse.down();
          for (let s = 1; s <= 8; s++) await q.mouse.move(sx + ((ex - sx) * s) / 8, sy + ((ey - sy) * s) / 8);
          const ghost = (await q.locator(".pisti-ghost.ok").count()) === 1;
          await q.mouse.up(); await W(q, 150);
          dragged = ghost && (await q.locator(".bk-hand .pc").count()) === n - 1 && (await q.locator(".pisti-ghost").count()) === 0;
          played++; continue;
        }
        if (trickBig === null && (await q.locator(".bk-trick .pc").count()) >= 3) {
          trickBig = await q.evaluate(() => {
            const cs = [...document.querySelectorAll(".bk-trick .pc")].map((c) => c.getBoundingClientRect());
            const top = document.querySelector(".batak-top").getBoundingClientRect().bottom, hint = document.querySelector(".batak-hint").getBoundingClientRect().top;
            return cs[0].height >= innerHeight * 0.2 && cs.every((r) => r.top >= top - 2 && r.bottom <= hint + 2);
          });
          if (process.env.SHOT2) await q.screenshot({ path: process.env.SHOT2 });
        }
        const ill = q.locator(".bk-card.illegal");
        if (!illegalSeen && (await ill.count()) && (await q.locator(".bk-card.legal").count())) {
          const n = await q.locator(".bk-hand .pc").count();
          await ill.first().tap(); await W(q, 100);
          illegalSeen = (await q.locator(".bk-hand .pc").count()) === n && /atılamaz/.test(await q.locator(".ct-msg").innerText().catch(() => ""));
          await q.locator(".ct-msg").tap().catch(() => {});
        }
        const legal = q.locator(".bk-card.legal");
        if (await legal.count()) { await legal.first().tap({ timeout: 1500 }).catch(() => {}); await legal.first().tap({ timeout: 600 }).catch(() => {}); played++; }
        await W(q, 120);
      }
      check("Batak: kâğıt parmakla masanın ortasına sürüklenip bırakılınca atılır (Pişti gibi)", dragged === true);
      check("Batak: yerdeki kâğıtlar büyük (en az 20 % ekran yüksekliği; önce 17 %), üst çubuğa ve ele taşmaz", trickBig === true);
      check("Batak: kurala uymayan kâğıt soluk, dokununca atılmaz ve uyarı çıkar", illegalSeen);
      const tbl = await q.locator(".batak-hand-end .batak-result tbody tr").evaluateAll((rs) => rs.map((r) => [...r.cells].map((c) => c.textContent.trim())));
      const sumTricks = tbl.reduce((a, r) => a + Number(r[2]), 0);
      check("Batak: 13 el oynanınca el sonu dökümü (4 oyuncu, alınan eller toplamı 13; ihaleyi alanın satırında ihale ve koz)", tbl.length === 4 && sumTricks === 13 && tbl.filter((r) => /^\d+ [♠♥♦♣]$/.test(r[1])).length === 1, JSON.stringify(tbl));
      await q.locator(".bk-next").tap(); await W(q, 300);
      check("Batak: sonraki elde yeniden 13 kâğıt, El 2/4", (await q.locator(".bk-hand .pc").count()) === 13 && /El 2\/4/.test(await q.locator(".bk-round").innerText()));
      await q.locator(".ct-leave").tap(); await W(q, 150);
      await q.locator(".quit-modal .danger").tap(); await W(q, 300);
      const st = await q.evaluate(() => JSON.parse(localStorage.getItem("wordokey.stats") || "{}"));
      check("Batak: oyun bitmeden çıkılırsa yenilgi sayılır ve profile Batak olarak işlenir", (st.byGame?.batak ?? 0) === 1 && (await q.locator(".batak-hub").count()) === 1);
      check("Batak: hata yok", q.errors.length === 0, q.errors.join(" | "));
      await q.context().close();
    }
    // Kelimelerin Kök Değeri: kalem hareketleri toplanır, rakamları tek basamağa iner; uzay tablosu altı kelime, hepsi 16 → 7
    {
      const h = await fresh(browser, "Pixel 7 landscape");
      await h.locator(".leader-wordnum").tap(); await W(h, 300);
      // Beğen | Yorum: iki büyük eşit parça (alttaki Paylaş kaldırıldı); çevrimdışı beğeni bu cihazda işaretlenir, yorumlar "çevrimiçi açılınca"
      const parts = await h.locator(".wordnum-social:not(.wordnum-social-3) > button").evaluateAll((bs) => bs.map((b) => ({ t: b.textContent.trim(), w: Math.round(b.getBoundingClientRect().width), y: Math.round(b.getBoundingClientRect().top) })));
      check("Kök Değeri: Beğen | Yorum iki eşit büyük parça, aynı satırda; altta Paylaş yok", parts.length === 2 && /Beğen/.test(parts[0].t) && /Yorum/.test(parts[1].t) && Math.max(...parts.map((p) => p.w)) - Math.min(...parts.map((p) => p.w)) <= 1 && new Set(parts.map((p) => p.y)).size === 1, JSON.stringify(parts));
      await h.locator(".wordnum-social:not(.wordnum-social-3) .wordnum-like-btn").tap(); await W(h, 150);
      check("Kök Değeri: Beğen'e basınca 'Beğendin' (kalp dolar)", /❤️ Beğendin/.test(await h.locator(".wordnum-social:not(.wordnum-social-3) .wordnum-like-btn").innerText()) && (await h.locator(".wordnum-social:not(.wordnum-social-3) .wordnum-like-btn").getAttribute("aria-pressed")) === "true");
      await h.locator(".wordnum-social:not(.wordnum-social-3) .wordnum-like-btn").tap(); await W(h, 150);
      check("Kök Değeri: tekrar basınca beğeni geri alınır", /Beğen$/.test((await h.locator(".wordnum-social:not(.wordnum-social-3) .wordnum-like-btn").innerText()).trim()));
      await h.locator(".wordnum-social:not(.wordnum-social-3) .wordnum-comment-btn").tap(); await W(h, 200);
      check("Kök Değeri: Yorum paneli açılır, çevrimdışı da yorum yazılır (bu cihazda)", /yalnızca bu cihazda/.test(await h.locator(".wordnum-comments").innerText()) && (await h.locator(".wordnum-comment-input").count()) === 1);
      await h.locator(".wordnum-comment-input").fill("Çok güzel bir sayfa"); await h.locator(".wordnum-comment-send").tap(); await W(h, 200);
      check("Kök Değeri: yazılan yorum listede, Yorum · 1", /Çok güzel bir sayfa/.test(await h.locator(".wordnum-comment-list").innerText()) && /Yorum\s*· 1/.test(await h.locator(".wordnum-social:not(.wordnum-social-3) .wordnum-comment-btn").innerText()));
      await h.locator(".wordnum-comment-list .wordnum-remove").first().tap(); await W(h, 150);
      check("Kök Değeri: kendi yorumu silinir", (await h.locator(".wordnum-comment-list li").count()) === 0);
      await h.locator(".wordnum-social:not(.wordnum-social-3) .wordnum-comment-btn").tap(); await W(h, 150);
      await h.locator(".wordnum-bio-btn").tap(); await W(h, 150);
      check("Kök Değeri: Biyografi düğmesi (Kelimelerin Gücü düğmesinin altında), penceresi açılır ve kapanır", (await h.locator(".wordnum-bio").count()) === 1 && (await h.evaluate(() => { const a = document.querySelector(".wordnum-bio-btn"), f = document.querySelector(".wordnum-power-btn"); return !!a && !!f && f.getBoundingClientRect().bottom <= a.getBoundingClientRect().top + 1; })));
      await h.locator(".wordnum-bio .modal-actions button").tap(); await W(h, 150);
      // İstanbul Mahalleleri kartları (34 mahalle kök 7, 34 mahalle kök 8) kullanıcının isteğiyle kaldırıldı
      check("Kök Değeri: İstanbul Mahalleleri kartları yok", (await h.locator(".wordnum-mah-table").count()) === 0 && !/Mahalle/.test(await h.locator(".wordnum-page").innerText()));
      // Facebook / Twitter / TikTok kaldırıldı; yerinde "Kelimelerin Gücü" düğmesi (kullanıcının isteği, 25.12.2026)
      check("Kök Değeri: Facebook, Twitter, TikTok düğmeleri yok; Biyografi'nin altında KELİMELERİN GÜCÜ düğmesi", (await h.locator(".wordnum-tw-btn, .wordnum-tt-btn, .login-fb.wordnum-fb-btn").count()) === 0 && (await h.locator(".wordnum-power-btn").innerText()).trim().endsWith("KELİMELERİN GÜCÜ") && (await h.locator(".wordnum-power-btn .wordnum-power-arrow").count()) === 1);
      await h.locator(".wordnum-power-btn").tap(); await W(h, 200);
      check("Kök Değeri: Kelimelerin Gücü sayfası açılır, Geri ile Kök sayfasına döner", (await h.locator(".wordpower-page").count()) === 1 && /KELİMELERİN GÜCÜ/.test(await h.locator(".wordpower-page h1").innerText()));
      // Kart numarası: her kartın resminin sağ üst köşesinde kırmızı yuvarlak; en alttaki kart 1, yukarı doğru artar
      await W(h, 600);
      const nos = await h.locator(".wordpower-page .power-no").allInnerTexts();
      const noPos = await h.locator(".wordpower-card").first().evaluate((c) => { const i = c.querySelector(".wordpower-img").getBoundingClientRect(), n = c.querySelector(".power-no").getBoundingClientRect(); return { right: Math.round(i.right - n.right), top: Math.round(n.top - i.top), bg: getComputedStyle(c.querySelector(".power-no")).backgroundImage }; });
      check("Kelimelerin Gücü: kartlar numaralı (en alttaki 1), numara resmin sağ üst köşesinde kırmızı yuvarlakta", nos.length > 0 && nos.map(Number).join() === nos.map((_, i) => nos.length - i).join() && noPos.right >= 0 && noPos.right < 20 && noPos.top >= 0 && noPos.top < 20 && /198, 40, 40|c62828/i.test(noPos.bg), JSON.stringify({ nos, noPos }));
      await h.locator(".wordpower-img").first().tap(); await W(h, 300);
      const zoomBox = await h.locator(".img-viewer img").boundingBox().catch(() => null);
      const vp = h.viewportSize();
      check("Kelimelerin Gücü: resme dokununca tam ekran büyür, ✕ ile kapanır", !!zoomBox && (zoomBox.height >= vp.height * 0.85 || zoomBox.width >= vp.width * 0.85), JSON.stringify({ zoomBox, vp }));
      await h.locator(".img-viewer-x").tap(); await W(h, 200);
      check("Kelimelerin Gücü: büyütme kapandı", (await h.locator(".img-viewer").count()) === 0);
      await h.locator(".wordpower-page .wordnum-x").tap(); await W(h, 200);
      const lastTable = await h.locator(".wordnum-page table").last().getAttribute("class");
      check("Kök Değeri: Okyanuslar tablosu ve Harf sayısal hesabı kaldırıldı; en altta Dağlar", (await h.locator(".wordnum-ocean-table").count()) === 0 && !/Harf sayısal hesabı/.test(await h.locator(".wordnum-page").innerText()) && /wordnum-mountain-table/.test(lastTable || ""));
      // Klavye açılınca yazı kutusu ekranın üstüne kayar (klavyenin altında kalmaz)
      await h.evaluate(() => window.scrollTo(0, 0)); await W(h, 200);
      await h.locator(".wordnum-input").tap(); await W(h, 1000);
      const inTop = await h.locator(".wordnum-input").evaluate((el) => Math.round(el.getBoundingClientRect().top));
      // Başlık sabit (yapışkan): kutu başlığın hemen altına gelir, başlığın altında kalmaz
      const headBottom = await h.locator(".wordnum-page > .wordnum-hero-row").first().evaluate((el) => Math.round(el.getBoundingClientRect().bottom));
      check("Kelimelerin Kök Değeri: yazı kutusuna dokununca kutu ekranın üstüne, sabit başlığın hemen altına kayar (klavyenin altında kalmaz)", inTop >= headBottom && inTop < headBottom + 60, `kutunun üstü ${inTop}px, başlığın altı ${headBottom}px`);
      // Yazarken sağ köşede ✕: klavye kapanır, Kök sayfasında kalınır; karanlık modda da yazı koyu (beyaz kutuda görünür)
      const dark = await h.locator(".wordnum-input").evaluate((el) => getComputedStyle(el).color);
      await h.locator(".wordnum-input").fill("ŞEYTAN"); await W(h, 200);
      const hadResult = (await h.locator(".wordnum-result").count()) === 1;
      await h.locator(".wordnum-kb-x").tap(); await W(h, 900);
      const st = await h.evaluate(() => ({ y: Math.round(window.scrollY), v: document.querySelector(".wordnum-input").value, r: document.querySelectorAll(".wordnum-result").length }));
      check("Kök Değeri: ✕ yazıyı ve hesap kartını kapatır, klavye kapanır, sayfanın en üstüne döner (ana menüye değil); yazı rengi koyu", hadResult && (await h.locator(".wordnum-page").count()) === 1 && st.v === "" && st.r === 0 && st.y < 5 && (await h.locator(".wordnum-kb-x").count()) === 0 && dark === "rgb(27, 27, 27)", JSON.stringify({ dark, ...st }));
      await h.locator(".wordnum-input").fill("kainat"); await W(h, 150);
      const root = (await h.locator(".wordnum-root b").innerText()).trim();
      const sum = await h.locator(".wordnum-sum").innerText();
      const rows = await h.locator(".wordnum-table:not(.wordnum-extra) tbody tr:not(.wordnum-group):not(.wordnum-note-row):not(.wordnum-share-row)").allInnerTexts();
      const groups = await h.locator(".wordnum-table:not(.wordnum-extra) tbody tr.wordnum-group").allInnerTexts();
      check("Kelimelerin Kök Değeri: KAİNAT = 3+3+2+3+3+2 = 16 → 7", root === "7" && sum.includes("16"), `${sum} → ${root}`);
      check("Kelimelerin Kök Değeri: uzay ve ışık kartı 38 kelime (uzay 19 + ışık 19; GÜNEŞ uzayda DÜNYA'nın altında), hepsi 7", rows.length === 38 && /GÜNEŞ/.test(rows[2]) && /ANDROMEDA\s.*25\s+7/.test(rows[13]) && /KARA DELİK\s+3\+3\+3\+3\+2\+4\+2\+2\+3\s+25\s+7/.test(rows[14]) && /ZAMAN TÜNELİ\s.*34\s+7/.test(rows[18]) && /^IŞIK\s/.test(rows[19]) && /ELEKTROMANYETİK/.test(rows[37]) && groups.length === 2 && rows.slice(0, 13).every((r) => /16\s+7/.test(r)) && rows.every((r) => /\s7 ✅/.test(r)), rows.join(" | "));
      const energy = await h.locator(".wordnum-energy tbody tr").allInnerTexts();
      const note = await h.locator(".wordnum-energy-note").innerText();
      // Sıralama: uzay+ışık, enerji, okyanuslar
      const heads = await h.locator(".wordnum-page > .wordnum-h, .wordnum-page > div > .wordnum-h").allInnerTexts();
      check("Kök Değeri: balık, kanatlı, kara, ülke ve mahalle listeleri kaldırıldı; enerjinin altında Denizler, en sonda Dağlar (Okyanuslar kaldırıldı)", !(await h.locator(".wordnum-fish, .wordnum-bird16, .wordnum-bird17, .wordnum-land16, .wordnum-land17, .wordnum-country7, .wordnum-country8").count()) && heads.findIndex((x) => /Denizler/.test(x)) === heads.findIndex((x) => /Enerji/.test(x)) + 1 && !heads.some((x) => /Okyanus/.test(x)) && /Dağlar/.test(heads[heads.length - 1]), heads.join(" | "));
      const spaceNote = await h.locator(".wordnum-table tbody tr").evaluateAll((trs) => trs.map((tr) => tr.className || tr.cells[0].innerText.trim()));
      check("Kelimelerin Kök Değeri: uzay notu (19 kelime) uzay 19'unun hemen altında, ışık 19'undan önce", /19 kelimenin kök değeri 7/.test(await h.locator(".wordnum-space-note").innerText()) && spaceNote.indexOf("wordnum-note-row") === 20 && spaceNote[19] === "ZAMAN TÜNELİ" && spaceNote[21] === "wordnum-share-row" && /light/.test(spaceNote[22]), spaceNote.slice(17, 23).join(" | "));
      check("Kelimelerin Kök Değeri: enerji 19'u (ŞİMŞEK … DUY, ENERJİ 19'U kartıyla aynı) hepsi 8, altında 19 kelime notu", energy.length === 19 && /ŞİMŞEK/.test(energy[0]) && /YILDIRIM/.test(energy[1]) && /ENERJİ/.test(energy[2]) && /DUY/.test(energy[18]) && energy.every((r) => /\s8 ✅/.test(r)) && /19 kelimenin kök değeri 8/.test(note), energy.join(" | ") + " | " + note);
      await h.locator(".wordnum-input").fill("ampül"); await W(h, 150);
      check("Kelimelerin Kök Değeri: Ü 5 hareket (AMPÜL = 16 → 7)", (await h.locator(".wordnum-sum").innerText()).includes("16"));
      await h.locator(".wordnum-input").press("Enter"); await W(h, 300); // klavye kapanır (yazı kutusu artık sayfanın üstünde)
      await h.locator(".wordnum-all-btn").tap(); await W(h, 800);
      const chips = await h.locator(".wordnum-chip").evaluateAll((es) => es.slice(0, 20).map((e) => `${e.classList.contains("space") ? "*" : ""}${e.textContent}`));
      const lens = await h.locator(".wordnum-chip:not(.space):not(.light)").evaluateAll((es) => es.map((e) => [...e.textContent].length));
      const cnt = await h.locator(".wordnum-count").innerText();
      // Düzen: harf sayısına göre başlıklı gruplar; her grupta taşlar eşit genişlikte, yazı taşmıyor, Türk alfabesine göre sıralı
      const layout = await h.locator(".wordnum-len-group").evaluateAll((gs) => gs.map((g) => {
        const bs = [...g.querySelectorAll(".wordnum-chip")];
        const ws = bs.map((b) => Math.round(b.getBoundingClientRect().width));
        const words = bs.map((b) => b.textContent);
        return { h: g.querySelector(".wordnum-len-h").textContent, equal: Math.max(...ws) - Math.min(...ws) <= 1, fits: bs.every((b) => b.scrollWidth <= b.clientWidth + 1), sorted: words.every((w, i) => i === 0 || words[i - 1].localeCompare(w, "tr") < 0) };
      }));
      check("Kelimelerin Kök Değeri: yediler harf sayısına göre gruplu; taşlar eşit genişlikte, yazı taşmıyor, alfabetik", layout.length > 3 && /harfli kelimeler \(\d/.test(layout[0].h) && layout.every((g) => g.equal && g.fits && g.sorted), JSON.stringify(layout.filter((g) => !(g.equal && g.fits && g.sorted)).slice(0, 3)) + " " + layout.slice(0, 3).map((g) => g.h).join(", "));
      check("Kelimelerin Kök Değeri: bütün yediler (sayısıyla); uzay altılısı ve ışık 12'lisi ayrı kutuda değil, beyaz taşlarda kendi harf grubunda", /\d+\.\d{3} kelimeden \d\.\d{3} tanesinin/.test(cnt) && !chips.some((c) => c.startsWith("*")) && (await h.locator(".wordnum-all-7 .wordnum-chip.space, .wordnum-all-7 .wordnum-chip.light").count()) === 0, `${cnt} | ${chips.slice(0, 8).join(" ")}`);
      check("Kelimelerin Kök Değeri: yediler en uzundan en kısaya sıralı", lens.length > 100 && lens.every((n, i) => i === 0 || lens[i - 1] >= n), `ilk ${lens.slice(0, 5)} son ${lens.slice(-3)}`);
      await h.locator(".wordnum-chip:not(.space):not(.light)").first().tap(); await W(h, 200);
      check("Kelimelerin Kök Değeri: listedeki kelimeye dokununca hesabı açılır (7)", (await h.locator(".wordnum-card .wordnum-root b").innerText()).trim() === "7");
      await h.locator(".wordnum-card .primary").tap(); await W(h, 150);
      await h.locator(".wordnum-all-btn").tap(); await W(h, 200);
      // Bütün sekizler: enerji 19'u ayrı değil, diğerleri gibi; harf sayısına göre gruplar, eşit taşlar, alfabetik
      await h.locator(".wordnum-all8-btn").tap(); await W(h, 1200);
      const cnt8 = await h.locator(".wordnum-all-8 .wordnum-count").innerText();
      const sp8 = await h.locator(".wordnum-all-8 .wordnum-chip.energy").allInnerTexts();
      const lay8 = await h.locator(".wordnum-all-8 .wordnum-len-group").evaluateAll((gs) => gs.map((g) => {
        const bs = [...g.querySelectorAll(".wordnum-chip")], ws = bs.map((b) => Math.round(b.getBoundingClientRect().width)), words = bs.map((b) => b.textContent);
        return { equal: Math.max(...ws) - Math.min(...ws) <= 1, fits: bs.every((b) => b.scrollWidth <= b.clientWidth + 1), sorted: words.every((w, i) => i === 0 || words[i - 1].localeCompare(w, "tr") < 0), n: [...words[0]].length };
      }));
      check(`Kök Değeri: bütün sekizler (${N8} kelime): enerji 19'u beyaz taşlarda kendi grubunda, harf sayısına göre gruplar, eşit taşlar, alfabetik, uzundan kısaya`, new RegExp(`\\d+\\.\\d{3} kelimeden ${N8.replace(".", "\\.")} tanesinin kök değeri 8`).test(cnt8) && sp8.length === 0 && lay8.length > 3 && lay8.every((g) => g.equal && g.fits && g.sorted) && lay8.every((g, i) => i === 0 || lay8[i - 1].n > g.n), `${cnt8} | ${sp8.join(" ")}`);
      await h.locator(".wordnum-all-8 .wordnum-chip:not(.energy)").first().tap(); await W(h, 200);
      check("Kök Değeri: sekizler listesinde kelimeye dokununca hesabı açılır (8)", (await h.locator(".wordnum-card .wordnum-root b").innerText()).trim() === "8");
      await h.locator(".wordnum-card .primary").tap(); await W(h, 150);
      await h.locator(".wordnum-all8-btn").tap(); await W(h, 150);
      await h.locator(".wordnum-all-btn").tap(); await W(h, 300);
      await h.locator(".wordnum-chip:not(.space):not(.light)").first().tap(); await W(h, 200);
      check("Kelimelerin Kök Değeri: listedeki kelimeye dokununca hesabı açılır (7)", (await h.locator(".wordnum-card .wordnum-root b").innerText()).trim() === "7");
      await h.locator(".wordnum-card .primary").tap();
      await h.locator(".wordnum-famous-btn:not(.wordnum-famous8-btn)").tap(); await W(h, 200);
      const f7 = await h.locator(".famous7-card b").allInnerTexts();
      // Düzen: her grupta kartlar uzundan kısaya; ikişer yan yana; tek kalan son kart ortada
      const f7l = await h.locator(".famous7-group").evaluateAll((gs) => gs.map((g) => {
        const cs = [...g.querySelectorAll(".famous7-card")];
        const lens = cs.map((c) => c.querySelector("b").textContent.length + c.querySelector("p").textContent.length);
        const box = g.querySelector(".famous7-cards").getBoundingClientRect(), last = cs[cs.length - 1].getBoundingClientRect();
        const centered = cs.length % 2 === 0 || Math.abs((last.left + last.right) / 2 - (box.left + box.right) / 2) < 3;
        return { sorted: lens.every((n, i) => i === 0 || lens[i - 1] >= n), centered, n: cs.length };
      }));
      check("Ünlü 7'liler: kartlar uzundan kısaya, tek kalan son kart ortada", f7l.every((g) => g.sorted && g.centered), JSON.stringify(f7l));
      check("Ünlü 7'liler: 6 konu, kıta / harika / İstanbul tepesi / yüzdeki delik / gökkuşağı / yedi göbek kartları", (await h.locator(".famous7-group").count()) === 6 && ["7 kıta", "Dünyanın 7 harikası", "İstanbul'un 7 tepesi", "Yüzdeki 7 delik", "Gökkuşağının 7 rengi", "Yedi göbek"].every((k) => f7.some((x) => x.startsWith(k))), f7.slice(0, 8).join(" | "));
      // Nasıl sayılır: sayfanın en üstünde (ilk tablodan önce), kısa; altında G, P, B çizgi çalışması; harf tablosu "devamı"nda
      const demoFirst = await h.evaluate(() => { const d = document.querySelector(".stroke-demo"), tb = document.querySelector(".wordnum-table"); return !!d && !!tb && !!(d.compareDocumentPosition(tb) & Node.DOCUMENT_POSITION_FOLLOWING); });
      check("Nasıl sayılır kartı sayfanın üstünde, ilk tablodan önce", demoFirst);
      const ex = await h.evaluate(() => { const d = document.querySelector(".stroke-demo-top"), x = document.querySelector(".stroke-extras"); if (!d || !x) return null; const a = d.getBoundingClientRect(), r = x.getBoundingClientRect(); return { after: !!(d.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING), gap: Math.round(r.top - a.bottom), h: Math.round(r.height), g: x.querySelectorAll(".stroke-g").length }; });
      check("Çizgi çalışması (G, P, B, Ü): ET kutusunun hemen altında, açık duran ayrı alan", !!ex && ex.after && ex.gap >= 0 && ex.gap < 40 && ex.h > 80 && ex.g === 1, JSON.stringify(ex));
      await h.locator(".stroke-more > summary").click(); await W(h, 200);
      check("Nasıl sayılır kartı: ET çizgi çizgi (E 4 + T 2 = 6 numaralı çizgi), G 2, P 2 / B 3, Ü 5", (await h.locator(".stroke-demo > .stroke-rows .stroke-num").count()) === 6 && (await h.locator(".stroke-demo > .stroke-sum").innerText()).includes("= 6") && (await h.locator(".stroke-g").count()) === 1 && (await h.locator(".stroke-u .stroke-sum").innerText()).includes("= 5") && (await h.locator(".stroke-one .stroke-total").allInnerTexts()).join(" ") === "G = 2 P = 2 B = 3 Ü = 5");
      check("Kelimelerin Kök Değeri: tarayıcı hatası yok", !h.errors.length, h.errors.slice(0, 2).join(" | "));
      await h.context().close();
    }
  }
  }

  if (want("7m")) {
  console.log("\n== 7m. Menü, profil, masalar, hazır mesajlar");
  {
    // Çayhane demliği: "Oyunu kapat" ile aynı kırmızı (SVG), yazıyla birlikte ortalı
    {
      const h = await fresh(browser, "Pixel 7 landscape", { played: 10, won: 6 });
      const r = await h.evaluate(() => {
        const stops = [...document.querySelectorAll(".cayhane-hub .teapot-icon linearGradient stop")].map((x) => x.getAttribute("stop-color"));
        const b = document.querySelector(".cayhane-hub").getBoundingClientRect(), top = document.querySelector(".cayhane-top").getBoundingClientRect();
        return { stops, off: Math.round(top.left + top.width / 2 - (b.left + b.width / 2)), emoji: document.querySelector(".cayhane-hub").textContent.includes("🫖") };
      });
      check("Çayhane demliği Oyunu kapat tonunda (#ef5350 → #b3261e), emoji yok, başlık hafif sola (simetrik)", r.stops.join() === "#ef5350,#b3261e" && !r.emoji && r.off <= 0 && r.off >= -12, JSON.stringify(r));
      await h.context().close();
    }
    // Profil istatistikleri: en yüksek puanlı kelime yok; en uzun kelime var, taşların altında puan yazmıyor
    {
      const h = await fresh(browser, "Pixel 7 landscape", { played: 10, won: 6 });
      await h.evaluate(() => { const st = JSON.parse(localStorage.getItem("wordokey.stats")); st.longestWord = "KALEMLİK"; st.bestWord = { word: "ZAM", value: 99 }; localStorage.setItem("wordokey.stats", JSON.stringify(st)); });
      await h.locator(".hub-rate").tap(); await W(h, 400);
      await h.getByRole("button", { name: /İstatistik/ }).tap(); await W(h, 400);
      const r = await h.evaluate(() => { const d = document.querySelector(".stats-detail"); const vals = [...d.querySelectorAll(".word-tiles .tile-value")].filter((x) => getComputedStyle(x).display !== "none").length; return { text: d.innerText, tiles: d.querySelectorAll(".word-tiles .tile").length, vals }; });
      check("profilde 'en yüksek puanlı kelime' yok, en uzun kelime (KALEMLİK) var, altında puan yok", !/puanlı/i.test(r.text) && !r.text.includes("99") && r.tiles === 8 && r.vals === 0 && /En uzun kelime/i.test(r.text), JSON.stringify(r).slice(0, 220));
      await h.context().close();
    }
    // Avatarın altında başarı oranı rozeti (seviye renginde); bilgisayar oyuncularında yok
    {
      const h = await fresh(browser, "Pixel 7 landscape", { played: 100, won: 77 });
      await h.locator(".hub-rate").tap(); await W(h, 400);
      const prof = await h.evaluate(() => { const b = document.querySelector(".profile-banner .avatar-rate"); return b ? { text: b.textContent, bg: getComputedStyle(b).backgroundColor } : null; });
      check("profil resminin altında başarı oranı rozeti: 77, kırmızı (Sosyete)", prof?.text === "77" && prof.bg === "rgb(229, 57, 53)", JSON.stringify(prof));
      await h.locator(".profile-close").tap(); await W(h, 300);
      // %77 Sosyete oyuncusu: kendi masası Sosyete'de (seviye sınırı: Çayhane'ye oturamaz)
      await TABLES.find((x) => x.name === "Sosyete 100").open(h); await W(h, 1200);
      const g = await h.evaluate(() => ({ me: document.querySelectorAll(".topbar-me").length, bots: document.querySelectorAll(".opp .avatar-rate").length }));
      check("oyun masasında üst çubukta kendi profil kutun yok (Uzay'daki gibi), bilgisayar oyuncularında rozet yok", g.me === 0 && g.bots === 0, JSON.stringify(g));
      await h.context().close();
    }
    // Profil resmi: yüklenen fotoğraf yoksa Facebook hesabında Facebook resmi, e-postada baş harf
    for (const [method, stored, want] of [["facebook", "https://example.com/fb.jpg", "photo"], ["email", "https://example.com/fb.jpg", "letter"], ["facebook", "data:image/jpeg;base64,AAAA", "letter"]]) {
      const h = await fresh(browser, "Pixel 7 landscape", { played: 10, won: 6 });
      await h.evaluate(([m, ph]) => { localStorage.setItem("wordokey.account", JSON.stringify({ method: m })); localStorage.setItem("wordokey.avatar", ph); }, [method, stored]);
      await h.reload(); await W(h, 800); if (await h.locator(".splash-hit").count()) await h.locator(".splash-hit").tap(); await W(h, 400);
      await h.locator(".hub-rate").tap(); await W(h, 400);
      const r = await h.evaluate(() => { const a = document.querySelector(".profile-banner .avatar"); return { photo: a.classList.contains("avatar-photo"), bg: a.style.backgroundImage, letter: a.firstChild?.nodeType === 3 ? a.firstChild.textContent : "", camera: !!document.querySelector(".profile-modal .photo-edit-btn"), left: localStorage.getItem("wordokey.avatar") }; });
      const ok = r.camera && (want === "photo" ? r.photo && r.bg.includes("fb.jpg") : !r.photo && r.letter === "Y") && (stored.startsWith("data:") ? r.left === null : true);
      check(`profil resmi (${method}${stored.startsWith("data:") ? ", eskiden yüklenmiş resim" : ""}): ${want === "photo" ? "Facebook resmi" : "adın baş harfi"}, fotoğrafın altında Düzenle düğmesi`, ok, JSON.stringify(r));
      await h.context().close();
    }
    {
      // Fotoğraf yükleme: Düzenle → Galeriden seç; resim kare 256 px JPEG olarak cihazda saklanır, Kaldır ile silinir
      const h = await fresh(browser, "Pixel 7 landscape", { played: 10, won: 6 });
      await h.locator(".hub-rate").tap(); await W(h, 400);
      await h.locator(".photo-edit-btn").tap(); await W(h, 300);
      const items = await h.locator(".photo-sheet-item").allInnerTexts();
      const png = Buffer.from(await h.evaluate(() => { const c = document.createElement("canvas"); c.width = 300; c.height = 450; const x = c.getContext("2d"); x.fillStyle = "#c00"; x.fillRect(0, 0, 300, 450); return c.toDataURL("image/png").split(",")[1]; }), "base64");
      await h.locator(".photo-sheet-item input:not([capture])").setInputFiles({ name: "ben.png", mimeType: "image/png", buffer: png }); await W(h, 800);
      // Önce "Fotoğrafı ayarla": 2:3 çerçeve; sürükle, yakınlaştır, Uygula
      const crop = h.locator(".photo-crop-frame");
      const cb = await crop.boundingBox().catch(() => null);
      check("fotoğraf yüklenmeden önce Fotoğrafı ayarla ekranı açılır (2:3 çerçeve, daire)", !!cb && Math.abs(cb.height / cb.width - 1.5) < 0.05 && (await h.locator(".photo-crop-circle").count()) === 1, JSON.stringify(cb));
      if (cb) {
        // Çerçeveyle aynı oranda (dik) fotoğraf da küçültülüp aşağı kaydırılabilir (yüz daireye sığsın)
        await h.locator(".photo-crop-bar input[type=range]").fill("0.5"); await W(h, 100);
        await h.mouse.move(cb.x + cb.width / 2, cb.y + cb.height / 2); await h.mouse.down(); await h.mouse.move(cb.x + cb.width / 2, cb.y + cb.height / 2 + cb.height / 8, { steps: 5 }); await h.mouse.up();
      }
      await h.locator(".photo-crop-apply").tap();
      await h.waitForFunction(() => !!localStorage.getItem("wordokey.avatarUpload"), null, { timeout: 30000 }).catch(() => {});
      await W(h, 400);
      const up = await h.evaluate(async () => { const a = document.querySelector(".profile-banner .avatar"); const v = localStorage.getItem("wordokey.avatarUpload") || ""; const i = new Image(); i.src = v; await i.decode().catch(() => {}); const c = document.createElement("canvas"); c.width = i.naturalWidth; c.height = i.naturalHeight; const x = c.getContext("2d"); x.drawImage(i, 0, 0); const px = (a, b) => x.getImageData(a, b, 1, 1).data[0]; return { photo: a.classList.contains("avatar-photo"), jpeg: v.startsWith("data:image/jpeg"), sheet: !!document.querySelector(".photo-sheet"), w: i.naturalWidth, h: i.naturalHeight, top: px(128, 6), mid: px(128, 260) }; });
      check("ayarlanan fotoğraf 256 × 384 (2:3) kaydedilir", up.w === 256 && up.h === 384, JSON.stringify(up));
      check("küçültülüp aşağı kaydırılan fotoğraf: üstte bulanık koyu dolgu, resim aşağıda", up.top < 175 && up.mid > 185, JSON.stringify(up));
      check("profil fotoğrafı: Düzenle → Fotoğraf çek / Galeriden seç; seçilen resim profil resmi oldu", items.length === 2 && /Fotoğraf çek/.test(items[0]) && /Galeriden seç/.test(items[1]) && up.photo && up.jpeg && !up.sheet, JSON.stringify({ items, up }));
      await h.locator(".photo-edit-btn").tap(); await W(h, 300);
      await h.locator(".photo-sheet-item.danger").tap(); await W(h, 400);
      const rm = await h.evaluate(() => ({ photo: document.querySelector(".profile-banner .avatar").classList.contains("avatar-photo"), left: localStorage.getItem("wordokey.avatarUpload") }));
      check("profil fotoğrafı: Fotoğrafı kaldır → yeniden adın baş harfi", !rm.photo && rm.left === null, JSON.stringify(rm));
      check("profil fotoğrafı testinde tarayıcı hatası yok", !h.errors?.length, (h.errors || []).slice(0, 2).join(" | "));
      await h.context().close();
    }
    // Kazanınca çip yağmuru: çipler ödül yazısına uçar, yazı 0'dan ödüle sayar; kaybedince yok
    for (const win of [true, false]) {
      const h = await fresh(browser, "Pixel 7 landscape", { played: 10, won: 6 });
      await TABLES[0].open(h); await W(h, 1200);
      await h.evaluate((w) => { const g = JSON.parse(localStorage.getItem("cinali.game")); g.state.history = [g.state.players.map((_, i) => (i === (w ? 0 : 1) ? 150 : 20))]; g.state.results = [{ winner: w ? 0 : 1, colorWin: null }]; g.state.phase = "gameOver"; g.state.handNo = g.state.totalHands; localStorage.setItem("cinali.game", JSON.stringify(g)); const _set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k !== "cinali.game") _set.call(this, k, v); }; }, win);
      await h.reload(); await W(h, 700); if (await h.locator(".splash-hit").count()) await h.locator(".splash-hit").tap(); await W(h, 400);
      await h.locator(".hub-right .primary.big").first().tap(); await W(h, 700);
      const mid = await h.evaluate(() => ({ chips: document.querySelectorAll(".fly-chip").length, banner: document.querySelector(".win-kumbara")?.textContent ?? "", win: document.querySelector(".banner.win-target")?.textContent ?? "" }));
      await W(h, 2800);
      const end = await h.evaluate(() => ({ chips: document.querySelectorAll(".fly-chip").length, banner: document.querySelector(".win-kumbara")?.textContent ?? "", win: document.querySelector(".banner.win-target")?.textContent ?? "", pop: !!document.querySelector(".win-pop"), table: !!document.querySelector(".modal .score-table, .modal table"), winnerLine: !!document.querySelector(".modal p.winner") }));
      if (win) check(`kazanınca da kaybedince olduğu gibi puan tablosu ekranı (ayrı Kumbara ekranı yok): çipler '+${TABLES[0].prize} çip kazandınız' yazısına akıyor, yazı sayarak artıyor, sonra temizleniyor`, mid.chips > 10 && !mid.win.includes(`+${TABLES[0].prize} `) && end.win.includes(`+${TABLES[0].prize} `) && !end.banner && end.pop && end.chips === 0 && end.table && end.winnerLine, JSON.stringify({ mid, end }));
      else check("kaybedince çip yağmuru yok", mid.chips === 0 && end.chips === 0 && !end.pop, JSON.stringify({ mid, end }));
      check(`çip yağmuru (${win ? "kazanınca" : "kaybedince"}): tarayıcı hatası yok`, !h.errors.length, h.errors.slice(0, 2).join(" | "));
      await h.context().close();
    }
    // Toplam kazanılan çip: kendi profilinde (hayatı boyunca), rakip kartında; bilgisayar oyuncusunda "–"
    {
      const h = await fresh(browser, "Pixel 7 landscape", { played: 10, won: 6 });
      await h.evaluate(() => { const st = JSON.parse(localStorage.getItem("wordokey.stats")); st.chipsWon = 12345; localStorage.setItem("wordokey.stats", JSON.stringify(st)); });
      await h.locator(".hub-rate").tap(); await W(h, 400);
      const mine = (await h.locator(".profile-modal .total-chips").innerText().catch(() => "")).replace(/\n/g, " ");
      check("profilde 'Toplam kazanılan çip: 12.345'", mine.includes("Toplam kazanılan çip") && mine.includes("12.345"), mine);
      await h.locator(".profile-close").tap(); await W(h, 300);
      await TABLES[0].open(h); await W(h, 1200);
      await h.locator(".opp .avatar").first().tap(); await W(h, 400);
      const bot = (await h.locator(".profile-modal .total-chips").innerText().catch(() => "")).replace(/\n/g, " ");
      check("bilgisayar oyuncusunun kartında 'Toplam kazanılan çip: –'", bot.includes("Toplam kazanılan çip") && bot.includes("–"), bot);
      await h.context().close();
    }
    // Çayhane: iki masa (25 → 100, 50 → 200; 100'lük masa kaldırıldı); menüde giriş yazısı yok (kullanıcının isteği, 24.12.2026)
    {
      const h = await fresh(browser, "Pixel 7 landscape", { played: 0, won: 0 });
      const sub = await h.locator(".cayhane-hub .caylak-sub").count();
      await h.locator(".cayhane-hub").tap(); await W(h, 400);
      const opts = (await h.locator(".cayhane-lobby .room-stake button").allInnerTexts()).map((x) => x.replace(/\s+/g, " ").trim());
      const fit = await h.evaluate(() => { const r = document.querySelector(".cayhane-lobby .lobby-info").getBoundingClientRect(); return r.right <= innerWidth && r.bottom <= innerHeight; });
      check("Çayhane menüde giriş yazısı yok; lobide 25→100, 50→200 (yeni oyuncu da oturabilir)", sub === 0 && opts.length === 2 && /25.*100/.test(opts[0]) && /50.*200/.test(opts[1]) && fit && (await h.locator(".cayhane-lobby .sosyete-sit").count()) === 1, JSON.stringify({ sub, opts, fit }));
      await h.context().close();
    }
    // Arkadaşla oyna yalnızca Sosyete ve Fifty Cent'te: Çayhane ve Çarli bekleme masasında davet yok
    // (9 oyunda %67: yeni oyuncu koruması sayesinde Çayhane, Çarli ve Fifty Cent'in üçüne de oturabilir)
    {
      const h = await fresh(browser, "Pixel 7 landscape", { played: 9, won: 6 });
      const seats = async () => h.evaluate(() => ({ invite: document.querySelectorAll(".invite-seat:not(.empty-seat)").length, empty: document.querySelectorAll(".invite-seat.empty-seat").length, text: [...document.querySelectorAll(".invite-seat")].map((x) => x.textContent).join("|") }));
      await h.locator(".cayhane-hub").tap(); await W(h, 400);
      check("Çayhane lobisinde Otur ve 'Arkadaşla oyna' var (Sosyete düzeni)", (await h.locator(".cayhane-lobby .sosyete-friend").count()) === 1 && (await h.locator(".cayhane-lobby .sosyete-sit").count()) === 1 && (await h.locator(".two-choices").count()) === 0);
      await h.locator(".cayhane-lobby .sosyete-sit").tap(); await W(h, 500);
      const cay = await seats();
      check("Çayhane bekleme masası: davet yok, 3 koltuk 'Bekleniyor'", cay.invite === 0 && cay.empty === 3 && cay.text.includes("Bekleniyor"), JSON.stringify(cay));
      await h.locator(".leave-round").tap(); await W(h, 400);
      await h.locator(".carli-hub").tap(); await W(h, 400);
      check("Çarli lobisinde Otur ve 'Arkadaşla oyna' var (Sosyete düzeni)", (await h.locator(".carli-lobby .sosyete-friend").count()) === 1 && (await h.locator(".two-choices").count()) === 0);
      await h.locator(".carli-lobby .sosyete-sit").tap(); await W(h, 500);
      const car = await seats();
      check("Çarli bekleme masası: davet yok, 3 koltuk 'Bekleniyor'", car.invite === 0 && car.empty === 3, JSON.stringify(car));
      await h.locator(".leave-round").tap(); await W(h, 400);
      await h.locator(".ozel-hub").tap(); await W(h, 400);
      await h.locator(".ozel-lobby .sosyete-friend").tap(); await W(h, 500);
      const oz = await seats();
      check("Fifty Cent 'Arkadaşla oyna': davet koltuğu var", oz.invite === 1 && oz.empty === 0, JSON.stringify(oz));
      await h.locator(".leave-round").tap(); await W(h, 400);
      await h.locator(".cayhane-hub").tap(); await W(h, 400);
      await h.locator(".cayhane-lobby .sosyete-friend").tap(); await W(h, 500);
      const cf = await seats();
      check("Çayhane 'Arkadaşla oyna': 2 kişilik özel oda, davet koltuğu var", cf.invite === 1 && cf.empty === 0, JSON.stringify(cf));
      await h.context().close();
    }
    // Mağaza ve Kurallar: sarı, yazı siyah; Okey ve 101 Okey düğmeleri aynı renk
    {
      const h = await fresh(browser, "Pixel 7 landscape", { played: 10, won: 6 });
      const r = await h.evaluate(() => Object.fromEntries([".numokey-hub", ".okey101-hub", ".shop-top", ".rules-top"].map((k) => { const c = getComputedStyle(document.querySelector(k)); return [k, [c.backgroundColor, c.backgroundImage, c.color]]; })));
      check("Mağaza ve Kurallar (sol üstte) ses düğmeleri gibi koyu gövde, yazı beyaz; Okey ve 101 Okey düğmeleri aynı renk", r[".shop-top"][0] === r[".rules-top"][0] && r[".shop-top"][1] === "none" && r[".shop-top"][2] === "rgb(255, 255, 255)" && r[".rules-top"][2] === "rgb(255, 255, 255)" && r[".okey101-hub"][1] === r[".numokey-hub"][1] && r[".okey101-hub"][2] === r[".numokey-hub"][2], JSON.stringify(r));
      await h.context().close();
    }
    // Masaya selam hazır mesajı: her masada yalnızca o masanınki, en başta, el sallayan yüzle
    for (const [name, want, others] of [["Çayhane 25", "Hello Çayhane", ["Hello Sosyete", "Hello Çarli", "Hello Fifty Cent"]], ["Çarli 100", "Hello Çarli", ["Hello Çayhane"]], ["Fifty Cent 100", "Hello Fifty Cent", ["Hello Çayhane"]], ["Sosyete 100", "Hello Sosyete", ["Hello Çayhane"]]]) {
      const h = await fresh(browser, "Pixel 7 landscape", { played: 10, won: 9 });
      await TABLES.find((x) => x.name === name).open(h); await W(h, 1500);
      await h.locator(".chat-room-btn").first().tap(); await W(h, 400);
      const msgs = await h.evaluate(() => [...document.querySelectorAll(".chat-msgs button")].map((x) => ({ t: x.textContent.trim(), face: !!x.querySelector(".hello-face") })));
      await h.locator(".chat-msgs .chat-hello").tap(); await W(h, 400);
      const bubble = await h.evaluate(() => [...document.querySelectorAll(".bubble, .chat-bubble")].some((x) => x.querySelector(".hello-face")));
      check(`${name}: hazır mesajlarda en başta '${want}' + el sallayan yüz, başka masanın selamı yok; balonda da yüz`, msgs[0]?.t === want && msgs[0]?.face && !msgs.some((m) => others.includes(m.t)) && bubble, JSON.stringify(msgs.slice(0, 2)));
      await h.context().close();
    }
    // Emoji şeridi: 13 emoji, kaydırma yok, hepsi tek satırda ekrana sığıyor (farklı telefonlarda)
    for (const d of ["Pixel 7 landscape", "Galaxy S8 landscape", "iPhone SE landscape"]) {
      const h = await fresh(browser, d, { played: 10, won: 9 });
      await TABLES[0].open(h); await W(h, 1500);
      await h.locator(".chat-room-btn").first().tap(); await W(h, 400);
      const r = await h.evaluate(() => { const c = document.querySelector(".chat-emojis"); const cr = c.getBoundingClientRect(); const bs = [...c.querySelectorAll("button")]; return { list: bs.map((x) => x.textContent).join(""), visible: bs.filter((x) => { const q = x.getBoundingClientRect(); return q.left >= cr.left - 1 && q.right <= cr.right + 1 && q.top >= cr.top - 1 && q.bottom <= cr.bottom + 1; }).length, scroll: c.scrollWidth > c.clientWidth + 1, rows: new Set(bs.map((x) => Math.round(x.getBoundingClientRect().top))).size, size: parseFloat(getComputedStyle(bs[0]).fontSize) }; });
      check(`emoji şeridi (${d}): 13 emoji, hepsi görünüyor, kaydırma yok, tek satır`, r.list === "😂😮😅😢😡👍👏👋👌✌️🙏❤️🔥" && r.visible === 13 && !r.scroll && r.rows === 1, JSON.stringify(r));
      await h.context().close();
    }
    // "Seri olalım lütfen" hazır mesajı kaldırıldı
    {
      const h = await fresh(browser, "Pixel 7 landscape", { played: 10, won: 9 });
      await TABLES[0].open(h); await W(h, 1500);
      await h.locator(".chat-room-btn").first().tap(); await W(h, 400);
      const msgs = await h.locator(".chat-msgs button").allInnerTexts();
      check("hazır mesajlarda 'Seri olalım lütfen' yok (11 mesaj)", !msgs.some((m) => m.includes("Seri olalım")) && msgs.length === 11, msgs.join(" | "));
      await h.context().close();
    }
    // Günlük çip yağmuru: bakiyesi 100'ün altında, en az 10 oyun: seviyesine göre (Sosyete 400 … Çayhane 100), günde bir kez
    for (const [won, chips, tier] of [[9, 400, "Sosyete"], [1, 100, "Çayhane"]]) {
      const h = await fresh(browser, "Pixel 7 landscape", { played: 10, won });
      await h.evaluate(() => { const w = JSON.parse(localStorage.getItem("cinali.wallet")); w.balance = 50; localStorage.setItem("cinali.wallet", JSON.stringify(w)); });
      await h.reload(); await W(h, 800); if (await h.locator(".splash-hit").count()) await h.locator(".splash-hit").tap(); await W(h, 700);
      const r = await h.evaluate(() => ({ bal: JSON.parse(localStorage.getItem("cinali.wallet")).balance, rain: document.querySelector(".chip-rain-card")?.textContent ?? "", drops: document.querySelectorAll(".chip-drop").length }));
      await h.reload(); await W(h, 800); if (await h.locator(".splash-hit").count()) await h.locator(".splash-hit").tap(); await W(h, 700);
      const again = await h.evaluate(() => ({ bal: JSON.parse(localStorage.getItem("cinali.wallet")).balance, rain: !!document.querySelector(".chip-rain") }));
      check(`çip yağmuru (${tier}): 50 → ${50 + chips}, çipler yağar; aynı gün ikinci kez yağmaz`, r.bal === 50 + chips && r.rain.includes(`${chips} çip`) && r.rain.includes(tier) && r.drops > 10 && again.bal === 50 + chips && !again.rain, JSON.stringify({ r, again }));
      await h.context().close();
    }
    {
      const h = await fresh(browser, "Pixel 7 landscape", { played: 9, won: 5 });
      await h.evaluate(() => { const w = JSON.parse(localStorage.getItem("cinali.wallet")); w.balance = 50; localStorage.setItem("cinali.wallet", JSON.stringify(w)); });
      await h.reload(); await W(h, 800); if (await h.locator(".splash-hit").count()) await h.locator(".splash-hit").tap(); await W(h, 700);
      check("çip yağmuru 10 oyundan önce yok (9 oyun, 50 çip)", JSON.parse(await h.evaluate(() => localStorage.getItem("cinali.wallet"))).balance === 50 && (await h.locator(".chip-rain").count()) === 0);
      await h.context().close();
    }
    // Ücretsiz destek (10 oyundan önce): çipi biten oyuncuya 12 saat sonra 100 çip kendiliğinden yüklenir (düğme yok)
    {
      const h = await fresh(browser, "Pixel 7 landscape", { played: 9, won: 4 });
      await h.evaluate(() => { const w = JSON.parse(localStorage.getItem("cinali.wallet")); w.balance = 10; w.brokeSince = Date.now() - 3 * 3600_000; localStorage.setItem("cinali.wallet", JSON.stringify(w)); });
      await h.reload(); await W(h, 800); if (await h.locator(".splash-hit").count()) await h.locator(".splash-hit").tap(); await W(h, 500);
      const wait = await h.locator(".refill-wait").innerText().catch(() => "");
      check("çipi biten oyuncu: '9 sa .. dk sonra kumbarana 100 çip ücretsiz yüklenecek' yazıyor", /100 çip ücretsiz yüklenecek/.test(wait) && /8 sa|9 sa/.test(wait), wait);
      await h.evaluate(() => { const w = JSON.parse(localStorage.getItem("cinali.wallet")); w.brokeSince = Date.now() - 12.1 * 3600_000; localStorage.setItem("cinali.wallet", JSON.stringify(w)); });
      await h.reload(); await W(h, 800); if (await h.locator(".splash-hit").count()) await h.locator(".splash-hit").tap(); await W(h, 900);
      const r = await h.evaluate(() => ({ bal: JSON.parse(localStorage.getItem("cinali.wallet")).balance, toast: document.querySelector(".toast")?.textContent ?? "", button: [...document.querySelectorAll("button")].some((b) => /Ücretsiz çipini al/.test(b.textContent)) }));
      check("12 saat dolunca düğmeye basmadan kumbaraya 100 çip yüklendi (10 → 110), '4 oyun hakkın var' bildirimi", r.bal === 110 && /100 çip yüklendi/.test(r.toast) && /4 oyun/.test(r.toast) && !r.button, JSON.stringify(r));
      await h.context().close();
    }
    // Sosyete simgesi: kırmızı kuşaksız siyah silindir şapka (özgün SVG); menüdeki düğmede ve lobide; araba hiçbir yerde yok
    {
      const h = await fresh(browser, "Pixel 7 landscape", { played: 10, won: 9 });
      const btn = await h.evaluate(() => ({ hat: !!document.querySelector(".usta-hub .top-hat-icon") && !document.querySelector(".usta-hub").textContent.includes("🎩"), car: !!document.querySelector(".usta-hub .car-icon") || document.querySelector(".usta-hub").textContent.includes("🚘") }));
      await h.locator(".usta-hub").tap(); await W(h, 400);
      const lobby = (await h.locator(".sosyete-lobby .room-seat").innerText().catch(() => ""));
      const lobbyHat = await h.locator(".sosyete-lobby .room-seat .top-hat-icon").count();
      check("Sosyete düğmesinde ve lobisinde siyah silindir şapka (kırmızı kuşaksız çizim), araba yok", btn.hat && !btn.car && lobbyHat === 1 && !lobby.includes("🎩") && !lobby.includes("🚘"), JSON.stringify({ btn, lobby, lobbyHat }));
      await h.locator(".leave-round").tap(); await W(h, 300);
      const pos = await h.evaluate(() => ({ mic: !!document.querySelector(".usta-hub .sosyete-mic"), emoji: document.querySelector(".usta-hub").textContent.includes("🎤") }));
      check("Sosyete düğmesinde mikrofon yok (kullanıcının isteği)", !pos.mic && !pos.emoji, JSON.stringify(pos));
      const wAll = await h.evaluate(() => [".cayhane-hub", ".carli-hub", ".ozel-hub", ".usta-hub"].map((k) => { const b = document.querySelector(k).getBoundingClientRect(); const w = document.querySelector(`${k} .w-corner`)?.getBoundingClientRect(); return !!w && w.left - b.left < 14 && w.top - b.top < 14 && document.querySelector(`${k} .w-corner`).textContent === "W"; }));
      const fifty = await h.evaluate(() => ({ mic: !!document.querySelector(".ozel-hub .fifty-mic") || document.querySelector(".ozel-hub").textContent.includes("🎤"), chat: document.querySelector(".ozel-hub").textContent.includes("💬") }));
      check("Fifty Cent düğmesinde 💬 ve 🎤 yok (kullanıcının isteği)", !fifty.mic && !fifty.chat, JSON.stringify(fifty));
      check("Ana menüdeki 4 Word Okey masa düğmesinde sol üst köşede W harf taşı", wAll.every(Boolean), JSON.stringify(wAll));
      await h.context().close();
    }
  }
  }

  if (want("7n")) {
  console.log("\n== 7n. Duyuru, Fifty Cent sohbeti, sayaç, seviye sınırı, liderlik, Sosyete şartı");
  {
    // Kürtçe/İngilizce kelime duyurusu kaldırıldı: ana menüde ve Kurallar'da gösterilmez (kelimeler yine geçerli)
    {
      const h = await fresh(browser, "Pixel 7 landscape");
      await h.evaluate(() => localStorage.removeItem("wordokey.news.words3")); await h.reload(); await W(h, 500);
      if (await h.locator(".splash-hit").count()) await h.locator(".splash-hit").tap(); await W(h, 500);
      check("Kürtçe/İngilizce kelime duyurusu çıkmaz", (await h.locator("[role=dialog]").filter({ hasText: "Kürtçe" }).count()) === 0);
      await h.locator(".rules-top, button:has-text('Kurallar')").first().tap(); await W(h, 400);
      const rules = await h.locator(".page").innerText().catch(() => "");
      check("Kurallar'da Kürtçe/İngilizce kelime maddesi yok", !/Kürtçe kelimeler/.test(rules) && !/İngilizce kelimeler/.test(rules));
      await h.context().close();
    }
    // Fifty Cent: menüde "Ücretsiz sohbet" etiketi; ilk girişte sohbet kuralları
    {
      const h = await fresh(browser, "Pixel 7 landscape", { played: 10, won: 6 });
      const tag = await h.locator(".ozel-hub .carli-chat").innerText().catch(() => "");
      const oldTag = await h.locator(".ozel-hub .chat-tag").count();
      await h.evaluate(() => localStorage.removeItem("wordokey.chatTerms"));
      await h.locator(".ozel-hub").tap(); await W(h, 400);
      const rules = await h.locator(".chat-terms").innerText().catch(() => "");
      await h.locator(".chat-terms .primary").tap().catch(() => {}); await W(h, 400);
      const lobbyTag = await h.locator(".room-tag").innerText().catch(() => "");
      check("Fifty Cent: menüde sohbet simgesi yok (21.12.2026'da kaldırıldı), ilk girişte sohbet kuralları (sesli sohbet satırı), lobide '💬 🎤 Sohbetli oyun'", tag === "" && oldTag === 0 && /Fifty Cent sohbet kuralları/.test(rules) && /sesli sohbet/i.test(rules) && /Sohbetli oyun/.test(lobbyTag) && lobbyTag.includes("🎤"), JSON.stringify({ tag, rules: rules.slice(0, 300), lobbyTag }));
      await h.context().close();
    }
    // El açma sınırı: yalnızca Sosyete'de 101 (ıstakanın solunda yazar); diğer masalarda sınır yok, tek kelime yeter
    for (const [name, need] of [["Sosyete 100", "101"], ["Çayhane 25", ""], ["Fifty Cent 100", ""]]) {
      const h = await fresh(browser, "Pixel 7 landscape");
      await TABLES.find((x) => x.name === name).open(h); await W(h, 1500);
      const shown = (await h.locator(".rack-need b").innerText({ timeout: 1500 }).catch(() => "")).trim();
      const saved = await game(h);
      check(need ? `El açma sınırı (${name}): ıstakada ${need} yazıyor` : `El açma (${name}): puan sınırı yok, ıstakada sayaç yok`, shown === need && String(saved?.state.openNeed ?? "") === need, `ekranda '${shown}', oyunda ${saved?.state.openNeed ?? "yok"}`);
      if (name === "Sosyete 100" && process.env.SHOT128) await h.screenshot({ path: process.env.SHOT128 });
      await h.context().close();
    }
    // Seviye sınırı: oyuncu kendi seviyesinin masasında ve bir alt grupta oynar
    for (const [pl, w, hub, lobby, blocked, want] of [
      [10, 9, ".cayhane-hub", ".cayhane-lobby", true, /Çayhane masasına oturamazsın[\s\S]*Sosyete oyuncususun[\s\S]*Sosyete ve Fifty Cent/],
      [10, 9, ".carli-hub", ".carli-lobby", true, /Çarli masasına oturamazsın/],
      [10, 6, ".cayhane-hub", ".cayhane-lobby", true, /Çayhane masasına oturamazsın[\s\S]*Fifty Cent oyuncususun[\s\S]*Fifty Cent ve Çarli/],
      [10, 6, ".carli-hub", ".carli-lobby", false, null],
      [10, 4, ".cayhane-hub", ".cayhane-lobby", true, /Çayhane masasına oturamazsın[\s\S]*Çarli oyuncususun[\s\S]*Çarli oyuncusu Çayhane'de oynayamaz/],
      [10, 4, ".carli-hub", ".carli-lobby", false, null],
      [3, 3, ".cayhane-hub", ".cayhane-lobby", false, null], // yeni oyuncu koruması: 3 oyunda %100, sınır 10 oyundan sonra
    ]) {
      const h = await fresh(browser, "Pixel 7 landscape", { played: pl, won: w });
      await h.locator(hub).tap(); await W(h, 400);
      const block = await h.locator(`${lobby} .rate-block`).innerText().catch(() => "");
      const sit = await h.locator(`${lobby} .sosyete-sit`).count();
      const who = pl < 10 ? `yeni oyuncu (${pl} oyunda %${Math.round((w / pl) * 100)})` : w === 9 ? "Sosyete oyuncusu (%90)" : w === 6 ? "Fifty Cent oyuncusu (%60)" : "Çarli oyuncusu (%40)";
      const where = hub.includes("cayhane") ? "Çayhane" : "Çarli";
      check(blocked ? `Seviye sınırı: ${who} ${where} masasına oturamaz, uyarı çıkar` : `Seviye sınırı: ${who} ${where} masasına oturabilir`,
        blocked ? want.test(block) && sit === 0 : !block && sit === 1, block.replace(/\n/g, " · ").slice(0, 200));
      await h.context().close();
    }
    // Liderlik: Profilim ve Kumbara'nın hemen altında iki düğme (tek satırda yan yana); oran listesinde 100 oyun şartı
    for (const d of ["Pixel 7 landscape", "iPhone SE landscape", "Galaxy S8 landscape"]) {
      const h = await fresh(browser, d, { played: 37, won: 21 });
      const r = await h.evaluate(() => {
        const g = (s) => document.querySelector(s)?.getBoundingClientRect();
        const me = g(".hub-me"), a = g(".hub-leaders .leader-chips"), b = g(".hub-leaders .leader-rate"); // b üstte, a altında
        return { ok: !!(me && a && b), stacked: a && b ? b.bottom <= a.top + 1 && Math.abs(a.width - b.width) < 2 : false,
          texts: [...document.querySelectorAll(".hub-leaders .leader-btn")].map((x) => x.textContent.trim()),
          // Sol sütun (liderlik düğmeleri dahil) sağdaki masa düğmelerinden uzun olmamalı: menünün boyunu düğmeler belirler
          leftFits: g(".hub-left").bottom <= g(".hub-right").bottom + 2 || document.documentElement.scrollHeight - innerHeight <= 1 };
      });
      // Profilim Profil'in, Ana akış Kumbara'nın altında; liderlik düğmeleri onların altında (kullanıcının isteği, 24.12.2026)
      check(`Liderlik düğmeleri (${d}): Profil / Kumbara'nın altında Profilim / Ana akış, onların altında Başarı oranı ve En çok çip (uzun, alt alta); menüyü uzatmıyor`, r.ok && r.stacked && r.leftFits && /Profilim/.test(r.texts[0]) && /Ana akış/.test(r.texts[1]) && /Başarı oranı en yüksekler/.test(r.texts[2]) && /En çok çip kazananlar/.test(r.texts[3]), JSON.stringify(r));
      if (d === "Pixel 7 landscape") {
        await h.locator(".leader-rate").tap(); await W(h, 300);
        const m = await h.locator(".leaders-modal").innerText();
        check("oran listesi açılır: 100 oyun şartı yazılı, oyuncunun durumu 37/100 oyun; Pişti kuralı yazılı", /en az 100 oyun/.test(m) && /37\/100 oyun/.test(m) && /En çok oynadığı oyun Pişti olan oyuncular bu listeye giremez/.test(m), m.replace(/\n/g, " · ").slice(0, 300));
        await h.locator(".leaders-modal .primary").tap(); await W(h, 200);
        // En çok oynadığı oyun Pişti olunca kendi satırında "listeye giremezsin" yazar
        const keep = await h.evaluate(() => { const v = localStorage.getItem("wordokey.stats"); const s = JSON.parse(v || "{}"); localStorage.setItem("wordokey.stats", JSON.stringify({ ...s, byGame: { ...(s.byGame || {}), pisti: 30 } })); return v; });
        await h.locator(".leader-rate").tap(); await W(h, 300);
        check("en çok Pişti oynayan oyuncunun kendi satırı: listeye giremezsin", /En çok Pişti oynadığın için listeye giremezsin/.test(await h.locator(".leaders-modal").innerText()));
        await h.locator(".leaders-modal .primary").tap(); await W(h, 200);
        await h.evaluate((v) => { if (v === null) localStorage.removeItem("wordokey.stats"); else localStorage.setItem("wordokey.stats", v); }, keep);
        await h.locator(".leader-chips").tap(); await W(h, 300);
        const c = await h.locator(".leaders-modal").innerText();
        check("çip listesi açılır (çevrimiçi kapalıyken kendi durumunu gösterir)", /En çok çip kazananlar/.test(c) && /sen/.test(c) && !/100 oyun/.test(c), c.replace(/\n/g, " · ").slice(0, 160));
        await h.locator(".leaders-modal .primary").tap(); await W(h, 200);
        await h.locator(".rules-top, button:has-text('Kurallar')").first().tap(); await W(h, 400);
        const rules = await h.locator(".page").innerText();
        check("Kurallar: oran listesine girmek için en az 100 oyun tamamlanması gerekir", /Başarı oranı en yüksekler listesine girebilmek için en az 100 oyun tamamlanması gerekir/.test(rules));
      }
      check(`liderlik testinde tarayıcı hatası yok (${d})`, !h.errors.length, h.errors.slice(0, 2).join(" | "));
      await h.context().close();
    }
    // Sosyete düğmesinde "PROF." etiketi, Fifty Cent'te "2 KİŞİLİK" etiketi yok (kaldırıldı)
    {
      const h = await fresh(browser, "Pixel 7 landscape", { played: 10, won: 6 });
      const n = await h.evaluate(() => document.querySelectorAll(".usta-hub .pro-tag, .ozel-hub .pro-tag").length);
      check("Sosyete'de PROF., Fifty Cent'te 2 KİŞİLİK etiketi yok", n === 0, String(n));
      await h.context().close();
    }
    // Başarı oranı halkası: ana menüde ve profilde, seviyesinin renginde
    for (const [won, tier, color] of [[2, "Çayhane", "#ff7a1a"], [4, "Çarli", "#f5c518"], [6, "Fifty Cent", "#1e88e5"], [8, "Sosyete", "#e53935"]]) {
      const h = await fresh(browser, "iPhone SE landscape", { played: 10, won });
      const r = await h.evaluate(() => { const b = document.querySelector(".hub-rate"); const c = b?.querySelectorAll("circle")[1]; const x = b?.getBoundingClientRect(); return { text: b?.textContent ?? "", stroke: c?.getAttribute("stroke"), fit: x ? x.right <= innerWidth && x.bottom <= innerHeight : false }; });
      check(`menüde (Profilim düğmesinde) başarı oranı halkası %${won * 10}: ${tier}, renk ${color}, "oyuncusu" yazmıyor`, r.text.includes(`%${won * 10}`) && r.text.includes(tier) && !r.text.includes("oyuncusu") && r.stroke === color && r.fit, JSON.stringify(r));
      await h.locator(".hub-rate").tap(); await W(h, 400);
      const card = await h.locator(".rate-card").innerText().catch(() => "");
      check(`profilde başarı oranı kartı %${won * 10} (${tier}), "oyuncusu" yazmıyor`, card.includes(tier) && !card.includes("oyuncusu") && card.includes(`10 oyunda ${won} galibiyet`), card.replace(/\n/g, " · "));
      await h.context().close();
    }
    // Çarli: Otur ve Arkadaşla oyna (Sosyete düzeni)
    const c = await fresh(browser, "Pixel 7 landscape", { played: 25, won: 12 }); // %48 Çarli oyuncusu
    await c.locator(".carli-hub").tap(); await W(c, 400);
    check("Çarli'de Otur ve 'Arkadaşla oyna' düğmeleri var", (await c.locator(".carli-lobby .sosyete-friend").count()) === 1 && (await c.locator(".carli-lobby .sosyete-sit").count()) === 1);
    await c.context().close();
  }
  {
    // Yeni oyuncu (hiç oyun yok, %0) de oturamaz; Çayhane ve Fifty Cent serbest
    const p = await fresh(browser, "Pixel 7 landscape", { played: 0, won: 0 });
    await p.locator(".usta-hub").tap(); await W(p, 400);
    for (const d of ["iPhone SE landscape", "Galaxy S8 landscape"]) {
      const q = await fresh(browser, d, { played: 12, won: 7 });
      await q.locator(".usta-hub").tap(); await W(q, 400);
      const r = await q.evaluate(() => { const g = (x) => document.querySelector(x).getBoundingClientRect(); const i = g(".lobby-info"), h = g(".room-seat"), m = g(".lobby-me"); return { top: i.top - h.bottom, bot: m.top - i.bottom }; });
      check(`Sosyete uyarısı (${d}): başlık ve oyuncu rozetiyle çakışmıyor`, r.top >= 0 && r.bot >= 0, JSON.stringify(r));
      await q.context().close();
    }
    check("yeni oyuncu (%0) Sosyete'ye oturamaz", (await p.locator(".sosyete-sit").count()) === 0 && (await p.locator(".rate-block").count()) === 1);
    await p.locator(".leave-round").tap(); await W(p, 300);
    await TABLES[0].open(p); await W(p, 1000);
    check("yeni oyuncu Çayhane'ye oturabilir", (await game(p))?.tableId === "caylak50");
    await p.context().close();
  }
  }

  if (want("7b")) {
  console.log("\n== 7b. Fifty Cent giriş şartı: başarı oranı en az %50 (7 dil)");
  for (const lang of LANGS) {
    // %49 (100 oyunda 49): oyun seçenekleri yerine uyarı; oyun açılmaz, çip alınmaz
    const p = await fresh(browser, "Pixel 7 landscape", { lang, played: 100, won: 49 });
    const b0 = await bal(p);
    await p.locator(".ozel-hub").tap(); await W(p, 400);
    const r = await p.evaluate(() => ({ choices: document.querySelectorAll(".ozel-lobby .sosyete-choices button").length, text: document.querySelector(".ozel-lobby .rate-block")?.textContent ?? "" }));
    check(`Fifty Cent (${lang}) %49: oyun düğmeleri yok, uyarı var (%50 ve %49 yazıyor)`, r.choices === 0 && r.text.includes("50") && r.text.includes("49"), r.text.slice(0, 80));
    await p.locator(".leave-round").tap(); await W(p, 300);
    check(`Fifty Cent (${lang}) %49: oyun açılmadı, çip alınmadı`, !(await game(p)) && (await bal(p)) === b0);
    await p.context().close();
    // %50 (2 oyunda 1): oturur
    const q = await fresh(browser, "Pixel 7 landscape", { lang, played: 2, won: 1 });
    await TABLES.find((x) => x.name === "Fifty Cent 100").open(q); await W(q, 1200);
    check(`Fifty Cent (${lang}) %50: oturabilir, oyun başladı`, (await game(q))?.tableId === "ozel2" && (await bal(q)) === 50000 - 100);
    check(`Fifty Cent (${lang}): tarayıcı hatası yok`, !p.errors.length && !q.errors.length, [...p.errors, ...q.errors].slice(0, 2).join(" | "));
    await q.context().close();
  }
  for (const d of ["iPhone SE landscape", "Galaxy S8 landscape"]) {
    const q = await fresh(browser, d, { played: 100, won: 49 });
    await q.locator(".ozel-hub").tap(); await W(q, 400);
    const r = await q.evaluate(() => { const g = (x) => document.querySelector(x).getBoundingClientRect(); const i = g(".ozel-lobby .lobby-info"), h = g(".ozel-lobby .room-seat"), m = g(".ozel-lobby .lobby-me"); return { top: i.top - h.bottom, bot: m.top - i.bottom }; });
    check(`Fifty Cent uyarısı (${d}): başlık ve oyuncu rozetiyle çakışmıyor`, r.top >= 0 && r.bot >= 0, JSON.stringify(r));
    await q.context().close();
  }
  {
    const p = await fresh(browser, "Pixel 7 landscape", { played: 0, won: 0 });
    await p.locator(".ozel-hub").tap(); await W(p, 400);
    check("yeni oyuncu (%0) Fifty Cent'e oturamaz", (await p.locator(".ozel-lobby .sosyete-choices button").count()) === 0 && (await p.locator(".ozel-lobby .rate-block").count()) === 1);
    await p.context().close();
  }
  }

  if (want("7c")) {
  console.log("\n== 7c. Çarli giriş şartı: başarı oranı en az %31 (7 dil)");
  for (const lang of LANGS) {
    // %30 (10 oyunda 3): oturma düğmesi yerine uyarı; oyun açılmaz, çip alınmaz
    const p = await fresh(browser, "Pixel 7 landscape", { lang, played: 10, won: 3 });
    const b0 = await bal(p);
    await p.locator(".carli-hub").tap(); await W(p, 400);
    const r = await p.evaluate(() => ({ sit: !!document.querySelector(".carli-lobby .sosyete-sit"), text: document.querySelector(".carli-lobby .rate-block")?.textContent ?? "", dice: !!document.querySelector(".carli-lobby .dice-icon") }));
    check(`Çarli (${lang}) %30: oturma düğmesi yok, uyarı var (%31 ve %30 yazıyor)`, !r.sit && r.text.includes("31") && r.text.includes("30") && r.dice, r.text.slice(0, 80));
    await p.locator(".leave-round").tap(); await W(p, 300);
    check(`Çarli (${lang}) %30: oyun açılmadı, çip alınmadı`, !(await game(p)) && (await bal(p)) === b0);
    const dice = await p.evaluate(() => { const d = document.querySelector(".carli-hub .dice-icon"); return d ? d.querySelectorAll("circle").length : 0; });
    check(`Çarli düğmesi (${lang}): tek zar, 4 gösterir (4 nokta)`, dice === 4, String(dice));
    await p.context().close();
    // %31 (100 oyunda 31): oturur, 4 kişilik, iki harfli kelimeler geçerli
    const q = await fresh(browser, "Pixel 7 landscape", { lang, played: 100, won: 31 });
    await TABLES.find((x) => x.name === "Çarli 100").open(q); await W(q, 1200);
    const g = await game(q);
    check(`Çarli (${lang}) %31: oturabilir, 4 kişilik, iki harfli kelimeler geçerli`, g?.tableId === "carli" && g?.state.players.length === 4 && !g?.state.minWord && (await bal(q)) === 50000 - 100);
    check(`Çarli (${lang}): tarayıcı hatası yok`, !p.errors.length && !q.errors.length, [...p.errors, ...q.errors].slice(0, 2).join(" | "));
    await q.context().close();
  }
  for (const d of ["iPhone SE landscape", "Galaxy S8 landscape"]) {
    const q = await fresh(browser, d, { played: 10, won: 3 });
    await q.locator(".carli-hub").tap(); await W(q, 400);
    const r = await q.evaluate(() => { const g = (x) => document.querySelector(x).getBoundingClientRect(); const i = g(".carli-lobby .lobby-info"), h = g(".carli-lobby .room-seat"), m = g(".carli-lobby .lobby-me"); return { top: i.top - h.bottom, bot: m.top - i.bottom }; });
    check(`Çarli uyarısı (${d}): başlık ve oyuncu rozetiyle çakışmıyor`, r.top >= 0 && r.bot >= 0, JSON.stringify(r));
    await q.context().close();
  }
  {
    // %30 oyuncu Çayhane'de oynar
    const p = await fresh(browser, "Pixel 7 landscape", { played: 10, won: 3 });
    await TABLES[0].open(p); await W(p, 1000);
    check("%30 oyuncu Çayhane'de oynayabilir", (await game(p))?.tableId === "caylak50");
    await p.context().close();
  }
  }

  if (want("8")) {
  console.log("\n== 8. Sosyete sohbetli masa (ücretsiz, küfür filtreli)");
  const CHAT = { tr: "Sesli sohbet", en: "Voice chat", de: "Sprachchat", fr: "Chat vocal", es: "Chat de voz", it: "Chat vocale", pt: "Chat de voz" };
  for (const lang of LANGS) {
    const p = await fresh(browser, "Pixel 7 landscape", { lang });
    // Ekranda büyük harfle gösterilir; asıl metin (textContent) karşılaştırılır (Türkçe İ/i farkı)
    // Yazılı etiket yerine sol üst köşede beyaz mikrofon; adı ekran okuyucu için aria-label'da
    const tag = await p.locator(".usta-hub .sosyete-mic").count();
    const oldTag = await p.locator(".usta-hub .chat-tag").count();
    check(`Sosyete düğmesi (${lang}): mikrofon ve yazılı etiket yok`, tag === 0 && oldTag === 0);
    await p.context().close();
  }
  {
    // Yetişkin: ilk girişte sohbet kuralları onayı; oyunda serbest yazı kutusu
    const p = await fresh(browser, "Pixel 7 landscape");
    await p.evaluate(() => localStorage.removeItem("wordokey.chatTerms"));
    await p.locator(".usta-hub").tap(); await W(p, 400);
    check("Sosyete ilk girişte sohbet kuralları penceresi", (await p.locator(".chat-terms").count()) === 1 && /Sosyete/.test(await p.locator(".chat-terms h3").innerText()));
    await p.locator(".chat-terms .primary").tap(); await W(p, 300);
    check("lobide 'Sohbetli oyun · ücretsiz' etiketi", /Sohbetli oyun/.test(await p.locator(".sosyete-lobby .room-tag").innerText().catch(() => "")));
    await p.locator(".sosyete-sit").tap(); await W(p, 300); await p.locator(".lobby-panel .primary").tap(); await W(p, 1500);
    await p.locator(".chat-room-btn").first().tap(); await W(p, 400);
    check("Sosyete oyununda serbest yazı kutusu var (yetişkin)", (await p.locator(".chat-panel input, .chat-text input, input[type=text]").count()) > 0);
    check("tarayıcı hatası yok", !p.errors.length, p.errors.slice(0, 2).join(" | "));
    await p.context().close();
    // Fifty Cent'te (yetişkin) serbest yazı kutusu var
    {
      const q = await fresh(browser, "Pixel 7 landscape");
      await TABLES.find((x) => x.name === "Fifty Cent 100").open(q); await W(q, 1500);
      await q.locator(".chat-room-btn").first().tap().catch(() => {}); await W(q, 400);
      check("Fifty Cent: serbest yazı kutusu var (yetişkin)", (await q.locator(".chat-input input").count()) === 1);
      // Telefon numarası ve sosyal medya hesabı gönderilmez; uyarı çıkar
      await q.locator(".chat-input input").fill("0532 123 45 67 ara beni");
      await q.locator(".chat-input input").press("Enter"); await W(q, 300);
      const note = (await q.locator(".chat-note").textContent().catch(() => "")) || "";
      check("Fifty Cent: telefon numarası gönderilmez, uyarı çıkar", /Telefon/.test(note) && (await q.locator(".chat-input input").inputValue()) !== "", note);
      await q.context().close();
    }
    // Çayhane'de serbest yazı yok (yalnızca hazır mesaj ve emoji)
    for (const tb of [TABLES[0]]) {
      const q = await fresh(browser, "Pixel 7 landscape");
      await tb.open(q); await W(q, 1500);
      await q.locator(".chat-room-btn").first().tap().catch(() => {}); await W(q, 400);
      check(`${tb.name}: serbest yazı kutusu yok`, (await q.locator("input[type=text]").count()) === 0);
      await q.context().close();
    }
    // 18 yaş altı: Sosyete'de oynar ama yazamaz
    const m = await fresh(browser, "Pixel 7 landscape");
    await m.evaluate(() => localStorage.setItem("wordokey.birthYear", "2012")); await m.reload(); await W(m, 600);
    if (await m.locator(".splash-hit").count()) await m.locator(".splash-hit").tap(); await W(m, 400);
    await m.locator(".usta-hub").tap(); await W(m, 400);
    await m.locator(".sosyete-sit").tap(); await W(m, 300); await m.locator(".lobby-panel .primary").tap(); await W(m, 1500);
    await m.locator(".chat-room-btn").first().tap().catch(() => {}); await W(m, 400);
    check("18 yaş altı Sosyete'de oynar ama serbest yazamaz", (await game(m))?.tableId === "usta" && (await m.locator("input[type=text]").count()) === 0);
    await m.context().close();
  }
  }

  if (want("9")) {
  console.log("\n== 9. Hamle süresi: tüm masalarda 38 sn");
  for (const [name, secs] of [["Çayhane 25", 38], ["Çayhane 50", 38], ["Çarli 100", 38], ["Çarli 250", 38], ["Fifty Cent 100", 38], ["Fifty Cent 500", 38], ["Fifty Cent 5000", 38], ["Sosyete 100", 38], ["Sosyete 1000", 38], ["Sosyete 10000", 38]]) {
    const ctx = await browser.newContext({ ...devices["Pixel 7 landscape"] });
    const p = await ctx.newPage(); p.errors = []; p.on("pageerror", (e) => p.errors.push(e.message));
    await p.clock.install();
    await p.goto(BASE);
    await p.evaluate(() => {
      localStorage.clear();
      localStorage.setItem("wordokey.news.words3", "1"); localStorage.setItem("wordokey.account", '{"method":"guest"}'); localStorage.setItem("wordokey.birthYear", "1980"); ["", ".uzay", ".cifte", ".pisti", ".tavla", ".okey"].forEach((r) => localStorage.setItem("wordokey.chatTerms" + r, "2026-12-01")); localStorage.setItem("wordokey.welcomeSeen", "1");
    localStorage.setItem("wordokey.legalConsent", JSON.stringify({ v: "2026-12-09" }));
      localStorage.setItem("wordokey.stats", JSON.stringify({ gamesPlayed: 10, gamesWon: 9, gamesLost: 1 }));
      localStorage.setItem("cinali.settings", JSON.stringify({ name: "Yılmaz", uiLang: "tr", gameLang: "tr", music: false, sound: false }));
      localStorage.setItem("cinali.wallet", JSON.stringify({ balance: 50000, lastDaily: new Date().toISOString().slice(0, 10) }));
    });
    await p.reload(); await p.clock.runFor(900); if (await p.locator(".splash-hit").count()) await p.locator(".splash-hit").tap(); await p.clock.runFor(400);
    await TABLES.find((x) => x.name === name).open(p); await p.clock.runFor(1200);
    // Sıra oyuncuda (çekme aşaması)
    await p.evaluate(() => { const g = JSON.parse(localStorage.getItem("cinali.game")); const me = g.state.players.findIndex((x) => !x.isBot); g.state.current = me; g.state.phase = "draw"; g.state.turnPlays = 0; localStorage.setItem("cinali.game", JSON.stringify(g)); const _set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k !== "cinali.game") _set.call(this, k, v); }; });
    await p.reload(); await p.clock.runFor(900); if (await p.locator(".splash-hit").count()) await p.locator(".splash-hit").tap(); await p.clock.runFor(400);
    await p.locator(".hub-right .primary.big").first().tap(); await p.clock.runFor(1500);
    const saved = JSON.parse(await p.evaluate(() => localStorage.getItem("cinali.game")));
    const left = Number((await p.locator(".timer-badge").innerText().catch(() => "")).replace(/\D/g, ""));
    check(`${name}: hamle süresi ${secs} sn (kayıtta ${saved.settings.turnSeconds}, ekranda ⏱ ${left})`, saved.settings.turnSeconds === secs && left <= secs && left >= secs - 3);
    // Süre dolmadan sıra değişmez; dolunca otomatik hamle yapılır (taş çekilip atılır)
    // Oyuncunun attığı taş sayısı oyun kaydından (sonraki oyuncu yandan alabilir; atılanlar yığınına bakılmaz)
    const myDiscards = async () => p.evaluate(() => { const g = JSON.parse(localStorage.getItem("cinali.game")); const me = g.state.players.findIndex((x) => !x.isBot); const name = g.state.players[me].name; return { n: g.state.log.filter((e) => e.k === "discarded" && e.p?.name === name).length, cur: g.state.current === me }; });
    const d0 = await myDiscards();
    await p.clock.runFor((secs - 10) * 1000);
    const mid = Number((await p.locator(".timer-badge").innerText().catch(() => "")).replace(/\D/g, ""));
    const d1 = await myDiscards();
    await p.clock.runFor(15 * 1000);
    // Yavaş makinede kayıt gecikebilir: kısa gerçek bekleme ile birkaç kez yokla
    let d2 = await myDiscards();
    for (let k = 0; k < 10 && d2.n === d0.n; k++) { await p.clock.runFor(1000); await p.waitForTimeout(300); d2 = await myDiscards(); }
    check(`${name}: ${secs - 10}. saniyede sıra hâlâ oyuncuda (⏱ ${mid}), süre dolunca otomatik taş atıldı`, d1.cur && d1.n === d0.n && mid <= 11 && mid >= 8 && d2.n === d0.n + 1, `atılan ${d0.n} → ${d1.n} → ${d2.n}`);
    check(`${name}: tarayıcı hatası yok`, !p.errors.length, p.errors.slice(0, 2).join(" | "));
    await ctx.close();
  }
  }

  await browser.close();
  console.log(fails ? `\n✗ ${fails} DENETİM BAŞARISIZ` : "\nHEPSİ GEÇTİ");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
