/**
 * Çevrimiçi oyun uçtan uca testi: iki gerçek tarayıcı, sunucu (Firebase emülatörü) üzerinden
 * aynı masada oynar. Çevrimiçi sürüm VITE_FIREBASE_EMULATOR=1 ile derlenir:
 *   VITE_FIREBASE_EMULATOR=1 npx vite build --outDir dist-online
 *   npx vite preview --outDir dist-online --host 127.0.0.1 --port 4174 &
 *   npx firebase emulators:exec --project demo-cinali --only auth,firestore,functions "node tests/e2e/online.cjs"
 * Herhangi bir denetim başarısız olursa çıkış kodu 1 olur.
 */
const { chromium, devices } = require("playwright");
const BASE = process.env.E2E_ONLINE_URL || "http://127.0.0.1:4174/";
let fails = 0;
const check = (label, ok, extra = "") => {
  console.log(`${ok ? "✓" : "✗"} ${label}${extra ? " — " + extra : ""}`);
  if (!ok) fails++;
};
const W = (p, ms) => p.waitForTimeout(ms);
/** Word Okey odaları menüdeki Word Okey düğmesinin ardındaki oda seçiminde. */
const oda = async (p, ad) => { if (!(await p.locator(".rooms-lobby").count())) { await p.locator(".wordokey-hub").tap(); await p.locator(".rooms-lobby").waitFor(); } await p.locator(`.${ad}-hub`).tap(); };
/** Koşul sağlanana kadar bekler (en çok ms). */
async function until(fn, ms = 15000, step = 250) {
  const end = Date.now() + ms;
  for (;;) {
    try { if (await fn()) return true; } catch { /* sayfa yenileniyor */ }
    if (Date.now() > end) return false;
    await new Promise((r) => setTimeout(r, step));
  }
}

async function player(browser, name) {
  const ctx = await browser.newContext({ ...devices["Pixel 7 landscape"] });
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.errors = [];
  p.on("pageerror", (e) => p.errors.push(e.message));
  await p.goto(BASE);
  await p.evaluate((name) => {
    localStorage.clear();
    localStorage.setItem("wordokey.account", '{"method":"guest"}');
    localStorage.setItem("wordokey.birthYear", "1980");
    localStorage.setItem("wordokey.welcomeSeen", "1");
    // Sohbetli masaların ilk giriş kartı (Uzay, Çiftetelli, Pişti, Tavla, Okey) testleri durdurmasın
    ["tavla", "pisti", "batak", "uzay", "cifte", "numokey", "okey101"].forEach((g) => localStorage.setItem(`wordokey.${g}IntroHide`, "1"));
    [".uzay", ".cifte", ".pisti", ".tavla", ".okey", ".batak"].forEach((r) => localStorage.setItem("wordokey.chatTerms" + r, "2026-12-01"));
    localStorage.setItem("wordokey.news.words3", "1");
    localStorage.setItem("wordokey.legalConsent", JSON.stringify({ v: "2026-12-09" }));
    localStorage.setItem("cinali.settings", JSON.stringify({ name, uiLang: "tr", gameLang: "tr", music: false, sound: false, vibration: false }));
  }, name);
  await p.reload();
  await W(p, 800);
  if (await p.locator(".splash-hit").count()) await p.locator(".splash-hit").tap();
  // Sunucudan kumbara gelir (hoş geldin hediyesi 999)
  await until(async () => /\d/.test(await p.locator(".kumbara-balance").innerText()), 20000);
  const welcome = p.locator(".modal .primary").first();
  if (await welcome.count()) await welcome.tap().catch(() => {});
  return p;
}
const kumbara = async (p) => Number((await p.locator(".kumbara-balance").innerText()).replace(/\D/g, ""));
const deckCount = async (p) => Number((await p.locator(".deck-count").innerText()).replace(/\D/g, ""));
/** Sıra bu oyuncuda mı: süre sayacı (⏱) yalnızca sıra sendeyken görünür. */
const myTurn = async (p) => (await p.locator(".timer-badge").count()) > 0;
const tilesOnRack = (p) => p.locator(".okey-rack .rack-slot .tile");

(async () => {
  // Sahte mikrofon (Sosyete sesli sohbet testi): izin sorusu otomatik onaylanır, cihaz bip sesi üretir
  const browser = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
  // CI'da iki parça aynı anda çalışır: ONLINE_PART=1 (sohbet, masalar, davet, hediye), 2 (masadan ayrılma, liderlik, Kök Değeri); boşsa hepsi
  const OP = process.env.ONLINE_PART || "";
  if (OP === "" || OP === "1") {
  console.log("\n== Çevrimiçi: Sosyete 4 kişilik masada sesli sohbet (mikrofonu açan herkes herkesle konuşur)");
  {
    const P = [await player(browser, "Sinan"), await player(browser, "Sevgi"), await player(browser, "Selma")];
    for (const p of P) {
      await p.evaluate(() => window.__woTest.call("testSetStats", { played: 10, won: 9 }));
      await p.evaluate(() => window.__woTest.call("heartbeat", { name: "x", adult: true }));
      await p.evaluate(() => ["", ".uzay", ".cifte", ".pisti", ".tavla", ".okey", ".batak"].forEach((r) => localStorage.setItem("wordokey.chatTerms" + r, "2026-12-01")));
      await W(p, 600);
    }
    for (const p of P) {
      await oda(p, "usta"); await W(p, 400);
      await p.locator(".sosyete-sit").tap();
      await until(async () => (await p.locator(".waiting-seats, .online-lobby .lobby-felt").first().count()) > 0);
    }
    await until(async () => { const t = await P[0].locator(".waiting-seats, .online-lobby .lobby-felt").first().innerText(); return /Sevgi/.test(t) && /Selma/.test(t); });
    await P[0].locator(".page.menu .primary.big, .online-lobby .lobby-panel .primary").first().tap();
    check("Sosyete: üç gerçek oyuncu (+1 bilgisayar) aynı masada oyuna başladı", await until(async () => { for (const p of P) if (!(await p.locator(".okey-rack").count())) return false; return true; }, 30000));
    check("Sosyete: masada 🎤 sesli sohbet düğmesi var", (await P[0].locator(".voice-btn").count()) === 1);
    for (const p of P) {
      await p.locator(".voice-btn").tap(); await W(p, 300);
      if (await p.locator(".voice-accept").count()) await p.locator(".voice-accept").tap();
      await W(p, 300);
    }
    const all = await until(async () => { for (const p of P) if (!(await p.locator(".voice-btn.voice-on").count())) return false; return true; }, 40000);
    check("Sosyete: üçü de mikrofonu açınca hepsinde 'Açık'", all);
    const peers = async (p) => p.evaluate(async () => {
      const m = window.__woVoicePcs; if (!m) return {};
      const out = {};
      for (const [k, pc] of m) { if (pc.connectionState !== "connected") continue; let n = 0; (await pc.getStats()).forEach((r) => { if (r.type === "inbound-rtp" && r.kind === "audio") n += r.bytesReceived || 0; }); out[k] = n; }
      return out;
    });
    // Üç bağlantının da kurulmasını bekle (her oyuncuda 2 bağlı eş)
    await until(async () => (await Promise.all(P.map(peers))).every((m) => Object.keys(m).length === 2), 30000);
    const a = await Promise.all(P.map(peers)); await W(P[0], 2500); const b = await Promise.all(P.map(peers));
    const ok = b.every((m, i) => Object.keys(m).length === 2 && Object.keys(m).every((k) => m[k] > (a[i][k] ?? 0)));
    check("Sosyete: her oyuncu diğer ikisinden ses alıyor (herkes herkese, 3 bağlantı)", ok, JSON.stringify(b.map((m) => Object.values(m))));
    // Selma kapatınca diğer ikisi birbirini duymaya devam eder
    await P[2].locator(".voice-btn").tap();
    await W(P[0], 2500);
    const c = await Promise.all(P.slice(0, 2).map(peers)); await W(P[0], 2000); const d = await Promise.all(P.slice(0, 2).map(peers));
    check("Sosyete: biri kapatınca kalan ikisi konuşmaya devam ediyor", (await P[2].locator(".voice-btn.voice-off").count()) === 1 && d.every((m, i) => Object.keys(m).length === 1 && Object.keys(m).every((k) => m[k] > (c[i][k] ?? 0))), JSON.stringify(d));
    check("Sosyete sesli sohbet testinde tarayıcı hatası yok", P.every((p) => !p.errors.length), P.flatMap((p) => p.errors).slice(0, 2).join(" | "));
    for (const p of P) await p.context().close();
  }

  console.log("\n== Çevrimiçi: iki oyuncu aynı Çayhane masasında (sunucu üzerinden)");
  const A = await player(browser, "Ali");
  const B = await player(browser, "Bea");
  const a0 = await kumbara(A), b0 = await kumbara(B);
  check("iki oyuncunun kumbarası sunucudan geldi (hoş geldin hediyesi)", a0 > 0 && b0 > 0, `${a0} / ${b0}`);

  // Ali oturur, bekleme masası açılır; Bea aynı masaya oturur
  await oda(A, "cayhane"); await W(A, 400);
  await A.locator(".cayhane-lobby .room-stake button").last().tap(); await A.locator(".cayhane-lobby .sosyete-sit").tap();
  await until(async () => (await A.locator(".waiting-seats, .online-lobby .lobby-felt").first().count()) > 0);
  await oda(B, "cayhane"); await W(B, 400);
  await B.locator(".cayhane-lobby .room-stake button").last().tap(); await B.locator(".cayhane-lobby .sosyete-sit").tap();
  const both = await until(async () => {
    const t = await A.locator(".waiting-seats, .online-lobby .lobby-felt").first().innerText();
    return t.includes("Ali") && t.includes("Bea");
  });
  check("Bea, Ali'nin bekleyen masasına oturdu (ikisi de bekleme ekranında birbirini görüyor)", both, (await A.locator(".waiting-seats, .online-lobby .lobby-felt").first().innerText().catch(() => "")).replace(/\n/g, " · "));

  // Hemen başla: boş koltuklara bilgisayar oturur
  await A.locator(".page.menu .primary.big, .online-lobby .lobby-panel .primary").first().tap();
  const started = await until(async () => (await A.locator(".okey-rack").count()) > 0 && (await B.locator(".okey-rack").count()) > 0, 20000);
  check("oyun ikisinde de başladı", started);
  const opp = async (p) => (await p.locator(".opp .name-btn, .topbar-center .name-btn").allInnerTexts()).join(" ");
  check("Ali rakiplerinde Bea'yı, Bea rakiplerinde Ali'yi görüyor", (await opp(A)).includes("Bea") && (await opp(B)).includes("Ali"), `${await opp(A)} | ${await opp(B)}`);
  const rackA = await tilesOnRack(A).count(), rackB = await tilesOnRack(B).count();
  check("ıstakalarda 14-15 taş var ve rakibin taşları görünmüyor", rackA >= 14 && rackA <= 15 && rackB >= 14 && rackB <= 15, `${rackA} / ${rackB}`);

  // Sırayla oyna: sırası gelen desteden çeker ve bir taş atar; diğer ekran aynı anda güncellenir
  let moves = 0, synced = 0;
  for (let k = 0; k < 60 && moves < 6; k++) {
    const p = (await myTurn(A)) ? A : (await myTurn(B)) ? B : null;
    if (!p) { await W(A, 400); continue; }
    if (await p.locator("button.deck:not([disabled])").count()) {
      await p.locator("button.deck").tap();
      await until(async () => (await tilesOnRack(p).count()) >= 15, 8000);
    }
    await tilesOnRack(p).last().tap();
    await p.locator(".rack-discard").tap();
    moves++;
    const ok = await until(async () => (await deckCount(A)) === (await deckCount(B)), 10000);
    if (ok) synced++;
    await W(A, 500);
  }
  check(`insan hamleleri (${moves}) iki ekranda da aynı anda görünüyor (deste sayısı eşit)`, moves >= 4 && synced === moves, `${synced}/${moves}`);

  // Emoji balonu karşı tarafa ulaşır; Çayhane'de serbest yazı yok
  await A.locator(".chat-room-btn").first().tap();
  await W(A, 300);
  check("Çayhane'de serbest yazı kutusu yok (sohbet yalnızca Sosyete ve Fifty Cent'te)", (await A.locator(".chat-input").count()) === 0 && (await B.locator(".chat-input").count()) === 0);
  await A.locator(".chat-emojis button").first().tap();
  const bubble = await until(async () => (await B.locator(".bubble").count()) > 0, 8000);
  check("Ali'nin emojisi Bea'nın ekranında balon olarak çıktı", bubble);
  await A.keyboard.press("Escape").catch(() => {});

  // Sayfa yenilenince oyuna geri dönülür
  await B.reload();
  await W(B, 1000);
  if (await B.locator(".splash-hit").count()) await B.locator(".splash-hit").tap();
  const back = await until(async () => (await B.locator(".okey-rack").count()) > 0, 20000)
    || (await B.locator(".hub-right .primary.big").first().tap().then(() => until(async () => (await B.locator(".okey-rack").count()) > 0, 15000)).catch(() => false));
  check("Bea sayfayı yenileyince aynı oyuna geri döndü", back && (await deckCount(A)) === (await deckCount(B)), `deste ${await deckCount(A).catch(() => "?")} / ${await deckCount(B).catch(() => "?")}`);

  // Hamle süresi (38 sn) dolunca sunucu otomatik hamle yapar
  const idle = (await until(async () => (await myTurn(A)) || (await myTurn(B)), 30000)) ? ((await myTurn(A)) ? A : B) : null;
  if (idle) {
    const d0 = await deckCount(idle);
    const moved = await until(async () => !(await myTurn(idle)) || (await deckCount(idle)) < d0, 60000, 1000);
    check("hamle yapılmayınca 38 sn sonra sunucu sırayı ilerletti (otomatik çek-at)", moved);
  } else check("hamle süresi testi için sıra bir oyuncuya gelmedi", false);

  // Ali oyundan çıkar; Bea'nın oyunu sürer (Ali'nin yerine bilgisayar)
  await A.locator(".quit-btn").tap();
  await A.locator(".quit-modal .danger").first().tap().catch(() => {});
  await until(async () => (await A.locator(".kumbara-balance").count()) > 0, 15000);
  const dB = await deckCount(B);
  let goes = false;
  for (let k = 0; k < 40 && !goes; k++) {
    if (await myTurn(B)) {
      if (await B.locator("button.deck:not([disabled])").count()) await B.locator("button.deck").tap();
      await W(B, 400);
      await tilesOnRack(B).last().tap();
      await B.locator(".rack-discard").tap();
    }
    await W(B, 700);
    goes = (await deckCount(B)) <= dB - 3 || (await B.locator(".modal .winner").count()) > 0;
  }
  check("Ali çıkınca Bea'nın oyunu sürüyor (Ali'nin yerinde bilgisayar oynuyor)", goes);
  const a1 = await kumbara(A);
  check("Ali'nin kumbarasından 50 giriş düştü (sunucu, Çayhane 50)", a1 === a0 - 50, `${a0} → ${a1}`);
  check("tarayıcı hatası yok", !A.errors.length && !B.errors.length, [...A.errors, ...B.errors].slice(0, 2).join(" | "));

  // ---- Sosyete: başarı oranı %76+ oyuncular ücretsiz yazışır, küfür filtresi ----
  console.log("\n== Çevrimiçi: Sosyete sohbetli masa (iki gerçek oyuncu, küfür filtresi)");
  const C = await player(browser, "Cem");
  const D = await player(browser, "Deniz");
  for (const p of [C, D]) {
    await p.evaluate(() => window.__woTest.call("testSetStats", { played: 10, won: 9 }));
    await p.evaluate(() => window.__woTest.call("heartbeat", { name: "x", adult: true }));
    await W(p, 800);
  }
  await C.evaluate(() => ["", ".uzay", ".cifte", ".pisti", ".tavla", ".okey", ".batak"].forEach((r) => localStorage.setItem("wordokey.chatTerms" + r, "2026-12-01")));
  await D.evaluate(() => ["", ".uzay", ".cifte", ".pisti", ".tavla", ".okey", ".batak"].forEach((r) => localStorage.setItem("wordokey.chatTerms" + r, "2026-12-01")));
  for (const p of [C, D]) {
    await oda(p, "usta"); await W(p, 400);
    await p.locator(".sosyete-sit").tap();
    await until(async () => (await p.locator(".waiting-seats, .online-lobby .lobby-felt").first().count()) > 0);
  }
  const met = await until(async () => { const t = await C.locator(".waiting-seats, .online-lobby .lobby-felt").first().innerText(); return t.includes("Cem") && t.includes("Deniz"); });
  check("Cem ve Deniz (başarı oranı %90) aynı Sosyete masasında", met);
  await C.locator(".page.menu .primary.big, .online-lobby .lobby-panel .primary").first().tap();
  await until(async () => (await C.locator(".okey-rack").count()) > 0 && (await D.locator(".okey-rack").count()) > 0, 20000);
  await C.locator(".chat-room-btn").first().tap(); await W(C, 300);
  const box = C.locator(".chat-input input");
  check("Sosyete'de serbest yazı kutusu var", (await box.count()) === 1);
  await box.fill("merhaba, iyi oyunlar");
  await C.locator(".chat-input button[type=submit], .chat-input button").first().tap();
  const seen = await until(async () => (await D.locator(".bubble-text").allInnerTexts()).some((x) => x.includes("merhaba")), 10000);
  check("Cem'in yazdığı mesaj Deniz'in ekranında görünüyor ", seen);
  await W(C, 1600);
  await box.fill("siktir git");
  await C.locator(".chat-input button[type=submit], .chat-input button").first().tap();
  const note = await until(async () => (await C.locator(".chat-note").count()) > 0, 8000);
  await W(D, 2500);
  const leaked = (await D.locator(".bubble-text").allInnerTexts()).some((x) => /siktir/i.test(x));
  check("küfürlü mesaj gönderilmedi: Cem uyarı aldı, Deniz görmedi", note && !leaked, (await C.locator(".chat-note").innerText().catch(() => "")).slice(0, 80));
  // Hazır "Hello Sosyete" mesajı (güvenlik kuralı yeni kimliğe izin veriyor) rakibe ulaşıyor
  await C.locator(".chat-msgs .chat-hello").tap();
  const hello = await until(async () => (await D.locator(".bubble, .chat-bubble").allInnerTexts()).some((x) => x.includes("Hello Sosyete")), 8000);
  check("Cem'in 'Hello Sosyete' hazır mesajı Deniz'e ulaştı", hello);
  check("Sosyete testinde tarayıcı hatası yok", !C.errors.length && !D.errors.length, [...C.errors, ...D.errors].slice(0, 2).join(" | "));

  // ---- Sosyete: arkadaşla oyna (özel masa, davet koduyla katılma) ----
  console.log("\n== Çevrimiçi: Sosyete arkadaşla oyna (davet kodu)");
  const E = await player(browser, "Ece");
  const F = await player(browser, "Fikret");
  for (const p of [E, F]) {
    await p.evaluate(() => window.__woTest.call("testSetStats", { played: 10, won: 9 }));
    await p.evaluate(() => window.__woTest.call("heartbeat", { name: "x", adult: true }));
    await p.evaluate(() => ["", ".uzay", ".cifte", ".pisti", ".tavla", ".okey", ".batak"].forEach((r) => localStorage.setItem("wordokey.chatTerms" + r, "2026-12-01")));
    await W(p, 800);
  }
  await oda(E, "usta"); await W(E, 400);
  await E.locator(".sosyete-friend").tap();
  const gotCode = await until(async () => /^[A-Z0-9]{6}$/.test((await E.locator(".invite-code").innerText()).trim()));
  const code = gotCode ? (await E.locator(".invite-code").innerText()).trim() : "";
  check("Ece Sosyete'de özel masa kurdu, davet kodu göründü", gotCode, code);
  check("masa adı Sosyete Özel", /Sosyete Özel/.test(await E.locator(".page.menu .muted").first().innerText().catch(() => "")));
  await F.goto(BASE + "#join=" + code);
  await F.reload();
  await W(F, 800);
  if (await F.locator(".splash-hit").count()) await F.locator(".splash-hit").tap();
  // İki kişilik özel masa dolunca oyun kendiliğinden başlar
  const started2 = await until(async () => (await E.locator(".okey-rack").count()) > 0 && (await F.locator(".okey-rack").count()) > 0, 20000);
  check("Fikret davet koduyla oturdu; iki kişilik masa kendiliğinden başladı, ikisi aynı masada", started2);
  check("rakip Fikret (bilgisayar oyuncusu yok)", /Fikret/.test(await opp(E)) && /Ece/.test(await opp(F)), `${await opp(E)} / ${await opp(F)}`);
  const oppRate = async (p) => p.evaluate(() => [...document.querySelectorAll(".opp .avatar-rate, .topbar-center .avatar-rate")].map((x) => x.textContent));
  check("rakibin avatarının altında başarı oranı (90) görünüyor", (await oppRate(E)).includes("90") && (await oppRate(F)).includes("90"), `${await oppRate(E)} / ${await oppRate(F)}`);
  check("özel Sosyete masasında sohbet var", (await E.locator(".chat-room-btn").count()) > 0);
  // Sıraları arka arkaya 2 kez otomatik oynanınca iki oyuncuya da uyarı
  await E.evaluate(async () => { const r = await window.__woTest.call("createPrivateTable", { type: "ustaozel", lang: "tr", name: "Ece" }); await window.__woTest.call("testRunTimeouts", { tableId: r.tableId, turns: 4 }); });
  const warned = await until(async () => (await E.locator(".idle-warn").count()) > 0 && (await F.locator(".idle-warn").count()) > 0, 10000);
  check("sırası 2 kez otomatik oynanınca uyarı çıktı (iki oyuncuda da)", warned, (await E.locator(".idle-warn").innerText().catch(() => "")).replace(/\n/g, " · ").slice(0, 120));
  const warnFits = await E.evaluate(() => { const r = document.querySelector(".idle-warn")?.getBoundingClientRect(); return r ? r.left >= 0 && r.right <= innerWidth && r.top >= 0 : false; });
  check("uyarı ekrana sığıyor", warnFits);
  await E.locator(".idle-warn button").tap();
  await W(E, 400);
  check("'Anladım, oynuyorum' ile uyarı kapanıyor", (await E.locator(".idle-warn").count()) === 0);
  check("arkadaşla oyna testinde tarayıcı hatası yok", !E.errors.length && !F.errors.length, [...E.errors, ...F.errors].slice(0, 2).join(" | "));

  // Masa daveti: Kabul et · Reddet · Engelle (engellemeden önce onay sorulur)
  console.log("\n== Çevrimiçi: gelen davette Kabul et / Reddet / Engelle");
  const G = await player(browser, "Gül"), H = await player(browser, "Hakan");
  const hUid = await H.evaluate(() => window.__woTest.uid());
  // Davet yalnızca aynı seviyedeki arkadaşa: Hakan da Sosyete seviyesinde
  await H.evaluate(() => window.__woTest.call("testSetStats", { played: 10, won: 9 }));
  await G.evaluate(async (h) => {
    await window.__woTest.call("testSetStats", { played: 10, won: 9 }); // Fifty Cent özel masası için oran %50+
    await window.__woTest.call("sendFriendRequest", { targetUid: h });
    const r = await window.__woTest.call("createPrivateTable", { type: "ozel2ozel", lang: "tr", name: "Gül" });
    await window.__woTest.call("inviteFriend", { tableId: r.tableId, friendUid: h });
  }, hUid);
  const gotInvite = await until(async () => (await H.locator(".invite-modal").count()) > 0, 25000);
  check("Hakan'a davet penceresi geldi", gotInvite);
  const btns = await H.locator(".invite-modal .modal-actions button").allInnerTexts();
  check("davette üç seçenek: Kabul et · Reddet · Engelle", btns.length === 3 && /Kabul et/.test(btns[0]) && /Reddet/.test(btns[1]) && /Engelle/.test(btns[2]), btns.join(" | "));
  await H.locator(".invite-modal .invite-block").tap(); await W(H, 200);
  check("Engelle'ye basınca önce onay sorulur", /Gül engellensin mi\?/.test(await H.locator(".invite-block-ask").innerText().catch(() => "")));
  await H.locator(".invite-block-ask button:not(.danger)").tap(); await W(H, 200);
  check("Vazgeç ile onay kapanır, davet durur", (await H.locator(".invite-block-ask").count()) === 0 && (await H.locator(".invite-modal").count()) === 1);
  await H.locator(".invite-modal .invite-block").tap(); await W(H, 200);
  await H.locator(".invite-block-ask button.danger").tap();
  const blockedOk = await until(async () => (await H.locator(".invite-modal").count()) === 0 && /Gül engellendi/.test(await H.locator(".toast").innerText().catch(() => "")), 8000);
  check("engelleyince davet kapanır, 'Gül engellendi.' yazar", blockedOk);
  const listed = await H.evaluate(async () => (await window.__woTest.call("blockedList")).blocked.map((x) => x.name));
  check("Gül, Hakan'ın engel listesinde", listed.includes("Gül"), JSON.stringify(listed));
  const again = await G.evaluate(async (h) => {
    const r = await window.__woTest.call("createPrivateTable", { type: "ozel2ozel", lang: "tr", name: "Gül" }).catch(() => null);
    return window.__woTest.call("inviteFriend", { tableId: r?.tableId, friendUid: h }).then(() => "BAŞARI", (e) => e.details?.code ?? e.code);
  }, hUid);
  check("engellenen Gül bir daha davet gönderemez", again !== "BAŞARI", again);
  check("davet testinde tarayıcı hatası yok", !G.errors.length && !H.errors.length, [...G.errors, ...H.errors].slice(0, 2).join(" | "));

  // Profil kartında hediyeler ve "Hediyeleri çipe dönüştür"
  console.log("\n== Çevrimiçi: profil kartında hediyeler, hepsini çipe dönüştür");
  const I = await player(browser, "İpek"), J = await player(browser, "Jale");
  const jUid = await J.evaluate(() => window.__woTest.uid());
  const iUid = await I.evaluate(() => window.__woTest.uid());
  await J.evaluate(async (i) => window.__woTest.call("sendFriendRequest", { targetUid: i }), iUid);
  await I.evaluate(async (j) => {
    await window.__woTest.call("sendFriendRequest", { targetUid: j });
    await window.__woTest.call("sendGift", { toUid: j, giftId: "kalem" });
    await window.__woTest.call("sendGift", { toUid: j, giftId: "kalem" });
  }, jUid);
  const k0 = await kumbara(J);
  await J.locator(".profile-chip").tap(); await W(J, 800);
  const shown = await until(async () => (await J.locator(".profile-gifts .profile-gift").count()) === 1, 10000);
  check("Jale'nin profil kartında hediyeler görünüyor (dolma kalem ×2)", shown && /×2/.test(await J.locator(".profile-gifts").innerText()), (await J.locator(".profile-gifts").innerText().catch(() => "")).replace(/\n/g, " · "));
  check("profil kartında 'Hediyeleri çipe dönüştür (+480 çip)' düğmesi", /480/.test(await J.locator(".profile-gifts-convert").innerText().catch(() => "")));
  await J.locator(".profile-gifts-convert").tap();
  const conv = await until(async () => (await J.locator(".profile-gifts .profile-gift").count()) === 0 && /480/.test(await J.locator(".profile-gifts .toast").innerText().catch(() => "")), 10000);
  check("hediyeler çipe döndü: vitrin boşaldı, '+480 çip' yazdı", conv);
  await J.locator(".profile-close").tap(); await W(J, 600);
  const k1 = await kumbara(J);
  check("kumbaraya 480 çip eklendi", k1 === k0 + 480, `${k0} → ${k1}`);
  check("hediye testinde tarayıcı hatası yok", !I.errors.length && !J.errors.length, [...I.errors, ...J.errors].slice(0, 2).join(" | "));

  }

  if (OP === "" || OP === "2") {
  // Oyun bitince biri masadan ayrılır, diğeri devam eder: dört masa türünde de aynı düzen
  {
    const tableOf = async (p) => {
      const uid = await p.evaluate(() => window.__woTest.uid());
      const r = await fetch(`http://127.0.0.1:8080/v1/projects/demo-cinali/databases/(default)/documents/users/${uid}`, { headers: { Authorization: "Bearer owner" } });
      return (await r.json()).fields?.activeTable?.stringValue ?? null;
    };
    const ROOMS = [
      { name: "Çayhane", n: 4, sit: async (p) => { await oda(p, "cayhane"); await W(p, 400); await p.locator(".cayhane-lobby .room-stake button").last().tap(); await p.locator(".cayhane-lobby .sosyete-sit").tap(); } },
      { name: "Çarli", n: 4, sit: async (p) => { await oda(p, "carli"); await W(p, 400); await p.locator(".carli-lobby .room-stake button").nth(0).tap(); await p.locator(".carli-lobby .sosyete-sit").tap(); } },
      { name: "Sosyete", n: 4, sit: async (p) => { await oda(p, "usta"); await W(p, 400); await p.locator(".sosyete-lobby .room-stake button").nth(0).tap(); await p.locator(".sosyete-sit").tap(); } },
      { name: "Fifty Cent", n: 4, sit: async (p) => { await oda(p, "ozel"); await W(p, 400); if (await p.locator(".chat-terms .primary").count()) { await p.locator(".chat-terms .primary").tap(); await W(p, 300); } await p.locator(".ozel-stake button").nth(0).tap(); await p.locator(".ozel-lobby .sosyete-sit").tap(); } },
    ];
    const NAMES = [["Lale", "Mert"], ["Nil", "Oğuz"], ["Pelin", "Rıza"], ["Sena", "Tarık"]];
    for (const [k, room] of ROOMS.entries()) {
      console.log(`\n== Çevrimiçi ${room.name}: oyun bitince biri masadan ayrılır, diğeri devam eder`);
      const [ln, mn] = NAMES[k];
      const L = await player(browser, ln), M = await player(browser, mn);
      for (const p of [L, M]) {
        // Seviye sınırı: her masaya kendi seviyesinin oranı (Çayhane %20, Çarli %40, Fifty Cent %60, Sosyete %90)
        await p.evaluate((st) => window.__woTest.call("testSetStats", st), { Çayhane: { played: 10, won: 2 }, Çarli: { played: 10, won: 4 }, "Fifty Cent": { played: 10, won: 6 }, Sosyete: { played: 10, won: 9 } }[room.name]);
        await p.evaluate(() => window.__woTest.call("heartbeat", { name: "x", adult: true }));
        await p.evaluate(() => ["", ".uzay", ".cifte", ".pisti", ".tavla", ".okey", ".batak"].forEach((r) => localStorage.setItem("wordokey.chatTerms" + r, "2026-12-01")));
        await W(p, 800);
      }
      for (const p of [L, M]) { await room.sit(p); await until(async () => (await p.locator(".waiting-seats, .online-lobby .lobby-felt, .okey-rack").count()) > 0, 20000); }
      // 4 kişilik masada ikisi bekleme odasında buluşur, hemen başlatılır; 2 kişilik masa dolunca kendiliğinden başlar
      if (room.n === 4) {
        await until(async () => new RegExp(mn).test(await L.locator(".waiting-seats, .online-lobby .lobby-felt").first().innerText()));
        await L.locator(".page.menu .primary.big, .online-lobby .lobby-panel .primary").first().tap();
      }
      check(`${room.name}: ${ln} ve ${mn} aynı masada oyuna başladı`, await until(async () => (await L.locator(".okey-rack").count()) > 0 && (await M.locator(".okey-rack").count()) > 0, 30000));
      const t1 = await tableOf(L);
      check(`${room.name}: ikisi aynı masada`, !!t1 && t1 === (await tableOf(M)));
      const lUid = await L.evaluate(() => window.__woTest.uid());
      await L.evaluate(([id, u]) => window.__woTest.call("testRunTimeouts", { tableId: id, winnerUid: u }), [t1, lUid]);
      check(`${room.name}: oyun bitti, ikisinde de 'Tekrar oyna' ve 'Menü' var`,
        await until(async () => (await L.locator(".next-leave").count()) > 0 && (await M.locator(".next-continue").count()) > 0, 15000));
      await L.locator(".next-leave").tap();
      check(`${room.name}: ${ln} 'Menü' dedi → ana menüye döndü`, await until(async () => (await L.locator(".hub-main").count()) > 0, 10000));
      // Diğeri 'Tekrar oyna' der: yeni masa aranır; kimse yoksa bilgisayar oturur (bütün masalarda 38 sn bekleme; kendiliğinden başlamaz)
      await M.locator(".next-continue").tap();
      const fresh = await until(async () => { const t2 = await tableOf(M); return (await M.locator(".okey-rack").count()) > 0 && (await M.locator(".next-continue").count()) === 0 && !!t2 && t2 !== t1; }, 60000);
      check(`${room.name}: ${mn} 'Tekrar oyna' dedi, yeni masa açıldı, 38 sn içinde kimse gelmeyince bilgisayarla oyun başladı`, fresh);
      // Adlar tam eşleşmeyle karşılaştırılır ("Bot Lale" bilgisayar oyuncusu, Lale değildir)
      const list = (await M.locator(".name-btn").allInnerTexts()).map((x) => x.trim());
      check(`${room.name}: yeni masada ${ln} yok, boş yerlerde bilgisayar var`, !list.includes(ln) && list.some((x) => x.startsWith("Bot ")), list.join(", "));
      check(`${room.name}: ${ln} ana menüde kaldı, masaya geri çekilmedi`, (await L.locator(".hub-main").count()) > 0 && !(await tableOf(L)));
      await L.context().close(); await M.context().close();
    }
  }

  console.log("\n== Çevrimiçi: liderlik listeleri (kupa, altın, gümüş; seviye rengi ve etiketi)");
  {
    const R = [["Kaan", 900, 800, 950000], ["Lale2", 300, 210, 940000], ["Mira", 200, 90, 930000], ["Nur", 150, 30, 920000]];
    const ps = [];
    for (const [n, pl, w, c] of R) { const p = await player(browser, n); await p.evaluate(([pl, w, c]) => window.__woTest.call("testSetStats", { played: pl, won: w, chipsWon: c }), [pl, w, c]); ps.push(p); }
    const V = ps[0];
    for (const kind of ["chips", "rate"]) {
      await V.locator(kind === "chips" ? ".leader-chips" : ".leader-rate").tap();
      await until(async () => (await V.locator(".leaders-list .leader-row").count()) >= 2, 15000);
      const rows = await V.locator(".leaders-list .leader-row").evaluateAll((es) => es.map((e) => ({ rank: e.querySelector(".leader-rank").textContent.trim(), name: e.querySelector(".leader-name").textContent.trim(), bg: getComputedStyle(e.querySelector(".avatar")).backgroundColor })));
      const ranks = rows.map((r) => r.rank);
      check(`${kind === "chips" ? "En çok çip kazananlar" : "Başarı oranı en yüksekler"}: 1. kupa 🏆, 2. altın 🥇, 3. gümüş 🥈, sonra sıra numarası`, ranks[0] === "🏆" && (ranks.length < 2 || ranks[1] === "🥇") && (ranks.length < 3 || ranks[2] === "🥈") && ranks.slice(3).every((x, i) => x === String(i + 4)), ranks.join(" "));
      if (kind === "chips") {
        const names = rows.map((r) => r.name);
        check("çip listesinde sıra ve seviye etiketi: Kaan (Sosyete oyuncusu) birinci, Lale2 (Fifty Cent), Mira (Çarli), Nur (Çayhane)",
          /^Kaan \(Sosyete oyuncusu\)/.test(names[0]) && /^Lale2 \(Fifty Cent oyuncusu\)/.test(names[1]) && /^Mira \(Çarli oyuncusu\)/.test(names[2]) && /^Nur \(Çayhane oyuncusu\)/.test(names[3]), names.slice(0, 4).join(" | "));
        check("profil rengi seviyenin rengi: kırmızı, mavi, sarı, turuncu", rows[0].bg === "rgb(229, 57, 53)" && rows[1].bg === "rgb(30, 136, 229)" && rows[2].bg === "rgb(245, 197, 24)" && rows[3].bg === "rgb(255, 122, 26)", rows.slice(0, 4).map((r) => r.bg).join(" | "));
      }
      await V.locator(".leaders-modal .primary").tap(); await W(V, 200);
    }
    for (const p of ps) await p.context().close();
  }

  console.log("\n== Çevrimiçi: Kök Değeri sayfası — beğeni ve herkese açık yorumlar");
  {
    const A = await player(browser, "Yazar"), B = await player(browser, "Okur");
    for (const p of [A, B]) { await p.locator(".hub-kok-btn").tap(); await W(p, 400); }
    await until(async () => /Beğen/.test(await A.locator(".wordnum-social:not(.wordnum-social-3) .wordnum-like-btn").innerText()), 10000);
    await A.locator(".wordnum-social:not(.wordnum-social-3) .wordnum-like-btn").tap();
    await until(async () => /Beğendin/.test(await A.locator(".wordnum-social:not(.wordnum-social-3) .wordnum-like-btn").innerText()), 10000);
    await A.locator(".wordnum-social:not(.wordnum-social-3) .wordnum-comment-btn").tap();
    await A.locator(".wordnum-comment-input").fill("Enerji üçlüsü çok güzel bir tespit!");
    await A.locator(".wordnum-comment-send").tap();
    const posted = await until(async () => /Enerji üçlüsü çok güzel/.test(await A.locator(".wordnum-comment-list").innerText().catch(() => "")), 15000);
    check("yorum yazılır ve hemen listede görünür (adıyla)", posted && /Yazar/.test(await A.locator(".wordnum-comment-list li").first().innerText()));
    await A.locator(".wordnum-comment-input").fill("bu ne amk");
    await A.locator(".wordnum-comment-send").tap();
    await until(async () => (await A.locator(".wordnum-comments .wordnum-social-msg").count()) > 0, 10000);
    check("küfürlü yorum yayımlanmaz, uyarı çıkar", /hızlı|küfür/.test(await A.locator(".wordnum-comments .wordnum-social-msg").innerText()) && !/amk/.test(await A.locator(".wordnum-comment-list").innerText()), await A.locator(".wordnum-comments .wordnum-social-msg").innerText());
    // Diğer oyuncu: sayfayı yeniden açınca beğeni sayısını ve yorumu görür
    await B.reload(); await W(B, 800);
    if (await B.locator(".splash-hit").count()) await B.locator(".splash-hit").tap();
    await until(async () => (await B.locator(".hub-kok-btn").count()) > 0, 15000);
    await B.locator(".hub-kok-btn").tap();
    await until(async () => (await B.locator(".wordnum-social:not(.wordnum-social-3) .wordnum-like-btn .wordnum-like-count").count()) > 0, 15000);
    const likeTxt = await B.locator(".wordnum-social:not(.wordnum-social-3) .wordnum-like-btn").innerText(), comTxt = await B.locator(".wordnum-social:not(.wordnum-social-3) .wordnum-comment-btn").innerText();
    check("diğer oyuncu beğeni ve yorum sayısını görür", /🤍 Beğen\s*·\s*[1-9]/.test(likeTxt) && /Yorum\s*·?\s*[1-9]/.test(comTxt), `${likeTxt} | ${comTxt}`);
    await B.locator(".wordnum-social:not(.wordnum-social-3) .wordnum-comment-btn").tap();
    await until(async () => /Enerji üçlüsü çok güzel/.test(await B.locator(".wordnum-comment-list").innerText().catch(() => "")), 15000);
    check("diğer oyuncu yorumu görür; başkasının yorumunda 'Şikâyet et' var", (await B.locator(".wordnum-comment-list li .wordnum-report").count()) > 0 && (await A.locator(".wordnum-comment-list li.mine .wordnum-report").count()) === 0);
    await B.locator(".wordnum-comment-list li .wordnum-report").first().tap();
    await until(async () => /Şikâyetin alındı/.test(await B.locator(".wordnum-comments").innerText()), 10000);
    check("şikâyet alındı mesajı", true);
    check("tarayıcı hatası yok", !A.errors.length && !B.errors.length, [...A.errors, ...B.errors].slice(0, 2).join(" | "));
    for (const p of [A, B]) await p.context().close();
  }

  }

  if (OP === "" || OP === "3") {
  // ---- Uzay ve Çiftetelli: çevrimiçi masa (iki gerçek oyuncu) ----
  for (const [hub, nm, code0] of [[".uzay-duel-row", "Uzay", "uzay"], [".ciftetelli-hub", "Çiftetelli", "cifte"]]) {
    console.log(`\n== Çevrimiçi: ${nm} arkadaşla oyna (2 kişilik özel oda) ve oyunun masası`);
    const U = await player(browser, "Umut"), V = await player(browser, "Vildan");
    const openGame = async (p) => {
      await p.locator(hub).tap(); await W(p, 400);
      await p.locator(".duel-intro-ok").waitFor({ timeout: 3000 }).catch(() => {});
      if (await p.locator(".duel-intro-ok").count()) { await p.locator(".duel-intro-ok").tap(); await W(p, 200); }
    };
    await openGame(U);
    await U.locator(".room-stake button").first().tap();
    await U.locator(".sosyete-friend").tap();
    const gotCode = await until(async () => /^[A-Z0-9]{6}$/.test((await U.locator(".invite-code").innerText()).trim()));
    const code = gotCode ? (await U.locator(".invite-code").innerText()).trim() : "";
    check(`${nm}: Arkadaşla oyna çevrimiçi özel oda açtı, davet kodu göründü`, gotCode, code);
    check(`${nm}: özel oda 2 kişilik, masa adı oyunun adı`, (await U.locator(".waiting-seats > *").count()) === 2 && new RegExp(nm).test(await U.locator(".page.menu .muted").first().innerText().catch(() => "")), await U.locator(".page.menu .muted").first().innerText().catch(() => ""));
    await V.goto(BASE + "#join=" + code);
    await V.reload();
    await W(V, 800);
    if (await V.locator(".splash-hit").count()) await V.locator(".splash-hit").tap();
    const started = await until(async () => (await U.locator(`.${code0}-game`).count()) > 0 && (await V.locator(`.${code0}-game`).count()) > 0, 20000);
    check(`${nm}: Vildan davet koduyla oturdu, oda dolunca oyun kendiliğinden başladı`, started);
    const oppName = async (p) => (await p.locator(".ct-top .ct-seat-name").innerText().catch(() => ""));
    check(`${nm}: rakip karşıda (bilgisayar yok)`, /Vildan/.test(await oppName(U)) && /Umut/.test(await oppName(V)), `${await oppName(U)} / ${await oppName(V)}`);
    // Uzay da Çiftetelli gibi sohbetli (yazılı ve sesli); sohbet akışı Çiftetelli bölümünde ayrıntılı denetlenir
    if (code0 !== "cifte") check(`${nm}: masada 💬 sohbet düğmesi var`, (await U.locator(".ct-chat-btn").count()) === 1);
    else {
      // Çiftetelli: yazılı sohbet (sunucu filtreli) ve sesli sohbet
      for (const p of [U, V]) {
        await p.evaluate(() => window.__woTest.call("heartbeat", { name: "x", adult: true }));
        await p.evaluate(() => ["", ".uzay", ".cifte", ".pisti", ".tavla", ".okey", ".batak"].forEach((r) => localStorage.setItem("wordokey.chatTerms" + r, "2026-12-01")));
      }
      check("Çiftetelli: masada 💬 sohbet ve 🎤 sesli sohbet düğmesi var", (await U.locator(".ct-chat-btn").count()) === 1 && (await U.locator(".voice-btn").count()) === 1 && (await V.locator(".voice-btn").count()) === 1);
      await U.locator(".ct-chat-btn").tap(); await W(U, 300);
      await U.locator(".ct-chat-panel .chat-input input").fill("Selam Vildan");
      await U.locator(".ct-chat-panel .chat-input button").tap();
      check("Çiftetelli: yazılan mesaj rakibin ekranında balon olarak göründü", await until(async () => /Umut: Selam Vildan/.test((await V.locator(".ct-bubbles").allInnerTexts()).join(" ")), 10000));
      await U.locator(".ct-chat-bg").click({ position: { x: 5, y: 5 } }); await W(U, 200);
      await V.locator(".ct-chat-btn").tap(); await W(V, 300);
      await V.locator(".ct-chat-panel .chat-emojis button").first().tap();
      check("Çiftetelli: emoji karşıya ulaştı", await until(async () => /Vildan:/.test((await U.locator(".ct-bubbles").allInnerTexts()).join(" ")), 10000));
      for (const p of [U, V]) {
        await p.locator(".voice-btn").tap(); await W(p, 300);
        if (await p.locator(".voice-accept").count()) await p.locator(".voice-accept").tap();
        await W(p, 300);
      }
      check("Çiftetelli: iki oyuncu mikrofonu açınca ikisinde de 'Açık'", await until(async () => (await U.locator(".voice-btn.voice-on").count()) > 0 && (await V.locator(".voice-btn.voice-on").count()) > 0, 40000));
      for (const p of [U, V]) await p.locator(".voice-btn").tap().catch(() => {});
    }
    // Sırası gelen desteden çeker ve bir taş atar; karşı taraf aynı anda görür
    let moves = 0;
    for (let k = 0; k < 4; k++) {
      const turnOf = async () => ((await U.locator(".ct-deck.ready").count()) ? U : (await V.locator(".ct-deck.ready").count()) ? V : null);
      let me = null;
      await until(async () => !!(me = await turnOf()), 10000);
      if (!me) {
        // Tanı: sıra kimsede görünmüyorsa iki ekranın durumu yazılsın
        const st = async (p) => p.evaluate(() => ({ hint: document.querySelector(".ct-hint")?.textContent, deck: document.querySelector(".ct-deck")?.className, discard: document.querySelector(".ct-discard")?.className + (document.querySelector(".ct-discard")?.disabled ? " [disabled]" : ""), over: !!document.querySelector(".ct-over"), modal: [...document.querySelectorAll(".modal, [role=dialog]")].map((x) => x.className).join(",") }));
        console.log(`  (tanı) ${nm} hamle ${moves}: U ${JSON.stringify(await st(U))} · V ${JSON.stringify(await st(V))}`);
        break;
      }
      const other = me === U ? V : U;
      const deck0 = Number((await me.locator(".ct-deck-n").innerText()).trim());
      // Sırası gelen oyuncunun destesi nabız gibi atar (animasyon): dokunuş beklemeden yapılır
      await me.locator(".ct-deck").tap({ force: true });
      await until(async () => Number((await other.locator(".ct-deck-n").innerText()).trim()) === deck0 - 1, 8000);
      if (k === 0) check(`${nm}: çekilen taş diğer oyuncunun ekranında desteden düştü`, Number((await other.locator(".ct-deck-n").innerText()).trim()) === deck0 - 1);
      // Çiftetelli'de işe yarayan taş alınınca sıra kendiliğinden geçer
      await W(me, 600);
      if (await me.locator(".ct-discard.ready, .ct-discard:not([disabled])").count()) {
        // Gerçek bir taş seç + At (boş yuvaların "gölge" taşı seçilemez: .ghost); atış sunucuya ulaşınca At düğmesi kapanır
        await me.locator(".ct-rack .ct-tile:not(.ghost)").first().tap({ force: true });
        await W(me, 150);
        await me.locator(".ct-discard").tap({ force: true });
        // Çiftin taşı atılırken oyun önce sorar ("Emin misin?"): onaylanır
        await W(me, 200);
        if (await me.locator(".risky-modal button.danger").count()) await me.locator(".risky-modal button.danger").tap();
        await until(async () => (await me.locator(".ct-discard[disabled]").count()) > 0, 8000);
      }
      moves++;
    }
    check(`${nm}: iki oyuncu sırayla hamle yaptı`, moves >= 3, `hamle ${moves}`);
    check(`${nm}: süre sayacı yalnızca sırası gelende`, ((await U.locator(".ct-timer-badge").count()) + (await V.locator(".ct-timer-badge").count())) <= 1);
    // Oyunu Umut kazanmış gibi bitir (sunucu ödemesi): Umut'ta kazanç, Vildan'da kaybetti
    const tid = await U.evaluate(() => window.__woTest.activeTable?.());
    if (tid) await U.evaluate(async (id) => { const uid = await window.__woTest.uid(); await window.__woTest.call("testRunTimeouts", { tableId: id, winnerUid: uid }); }, tid);
    const lostShown = await until(async () => (await V.locator(".ct-over").count()) > 0, 15000);
    check(`${nm}: oyun bitti, kaybeden Vildan sonucu gördü`, !!tid && lostShown, tid ?? "masa kimliği yok");
    await until(async () => (await U.locator(".ct-over").count()) > 0, 15000);
    check(`${nm}: özel odada 'Tekrar oyna' sayacı yok, Menü var`, (await U.locator(".ct-over .ct-menu").count()) === 1 && (await U.locator(".ct-over .next-auto").count()) === 0);
    await U.locator(".ct-over .ct-menu").tap();
    check(`${nm}: Menü ile ana ekrana dönüldü`, await until(async () => (await U.locator(hub).count()) > 0, 8000));
    // Oyunun masası (Uzay ve Çiftetelli 2 kişilik): Otur → bekleme odası → bilgisayarlarla başlar
    const seatsN = 2;
    await V.locator(".ct-over .ct-menu").tap();
    await until(async () => (await V.locator(hub).count()) > 0, 8000);
    await openGame(V);
    await V.locator(".room-stake button").first().tap();
    await V.locator(".sosyete-sit").tap();
    const waiting = await until(async () => (await V.locator(".waiting-seats, .online-lobby .lobby-felt").first().count()) > 0, 15000);
    check(`${nm}: Otur ${seatsN} kişilik çevrimiçi bekleme odasını açtı${seatsN === 2 ? " (rakip aranıyor)" : ""}`, waiting && (await V.locator(".online-lobby .lobby-seat").count()) === seatsN && /\b(3[0-8]|[12]?\d) saniye/.test(await V.locator(".lobby-panel").innerText()) && (seatsN === 4 || (await V.locator(".opp-searching").count()) === 1), await V.evaluate(() => `koltuk ${document.querySelectorAll(".online-lobby .lobby-seat").length}, sınıf ${document.querySelector(".lobby")?.className}, ${document.querySelector(".lobby-panel")?.textContent?.slice(0, 120)}`));
    // 4 kişilik masada "Şimdi başlat", 2 kişilik rakip aramada "Bilgisayarla oyna"
    if (seatsN === 2) await V.locator(".opp-searching .primary").tap().catch(() => {});
    else await V.getByRole("button", { name: "Şimdi başlat" }).tap().catch(() => {});
    const four = await until(async () => (await V.locator(`.${code0}-game .ct-seat`).count()) === seatsN - 1, 40000);
    check(`${nm}: ${seatsN} kişilik masa bilgisayarlarla başladı`, four);
    check(`${nm} çevrimiçi testinde tarayıcı hatası yok`, !U.errors.length && !V.errors.length, [...U.errors, ...V.errors].slice(0, 2).join(" | "));
    for (const p of [U, V]) await p.context().close();
  }

  // ---- Batak: 4 kişilik çevrimiçi masa (iki gerçek oyuncu + iki bilgisayar) ----
  {
    console.log("\n== Çevrimiçi: Batak arkadaşlarla oyna (4 kişilik özel oda)");
    const U = await player(browser, "Umut"), V = await player(browser, "Vildan");
    await U.locator(".batak-hub").tap(); await W(U, 400);
    await U.locator(".sosyete-friend").tap();
    const gotCode = await until(async () => /^[A-Z0-9]{6}$/.test((await U.locator(".invite-code").innerText()).trim()));
    check("Batak: özel oda 4 kişilik, davet kodu göründü", gotCode && (await U.locator(".waiting-seats > *").count()) === 4 && /Batak/.test(await U.locator(".page.menu .muted").first().innerText()));
    const code = (await U.locator(".invite-code").innerText()).trim();
    await V.goto(BASE + "#join=" + code);
    await V.reload();
    await W(V, 800);
    if (await V.locator(".splash-hit").count()) await V.locator(".splash-hit").tap();
    await until(async () => /Vildan/.test(await U.locator(".waiting-seats").innerText()), 20000);
    await U.getByRole("button", { name: "Şimdi başlat" }).tap();
    check("Batak: iki oyuncu ve iki bilgisayarla başladı, herkeste 13 kâğıt", await until(async () => (await U.locator(".bk-hand .pc").count()) === 13 && (await V.locator(".bk-hand .pc").count()) === 13, 20000));
    check("Batak: Vildan Umut'un sağında, Umut Vildan'ın solunda", /Vildan/.test(await U.locator(".bk-right .bk-name").innerText()) && /Umut/.test(await V.locator(".bk-left .bk-name").innerText()));
    // İkisi de sırası gelince oynar: pas (olmazsa en küçük ihale), koz ilk düğme, kurala uyan ilk kâğıt
    const act1 = async (p) => {
      const tap = async (sel) => { if (!(await p.locator(sel).count())) return false; await p.locator(sel).first().tap({ force: true, timeout: 2000 }).catch(() => {}); return true; };
      if (await tap(".bk-pass") || await tap(".bk-num") || await tap(".bk-suit")) return;
      if (await tap(".bk-card.selected.legal")) { await W(p, 150); return; }
      await tap(".bk-card.legal");
    };
    const left = async (p) => p.locator(".bk-hand .pc").count();
    let maxTrick = 0;
    const end = Date.now() + 150000;
    while (Date.now() < end && !((await U.locator(".batak-hand-end").count()) && (await V.locator(".batak-hand-end").count()))) {
      await Promise.all([act1(U), act1(V)]);
      maxTrick = Math.max(maxTrick, await U.locator(".bk-trick .bk-played").count());
      await W(U, 60);
    }
    const table = async (p) => p.locator(".batak-hand-end tbody tr").evaluateAll((rs) => rs.map((r) => [...r.cells].map((c) => c.textContent.trim())));
    const tu = await table(U), tv = await table(V);
    check("Batak: bir el sonuna kadar oynandı; el sonu dökümü iki ekranda aynı (alınan eller toplamı 13)", tu.length === 4 && tu.reduce((a, r) => a + Number(r[2]), 0) === 13 && JSON.stringify([...tu].sort()) === JSON.stringify([...tv].sort()), JSON.stringify(tu) + ` kalan ${await left(U)}/${await left(V)}`);
    check("Batak: atılan kâğıtlar ortada tek tek göründü", maxTrick >= 3, `en çok ${maxTrick}`);
    check("Batak: 12 sn sonra ikinci el kendiliğinden dağıtıldı", await until(async () => /El 2\/4/.test(await U.locator(".bk-round").innerText()) && (await U.locator(".bk-hand .pc").count()) === 13 && (await V.locator(".bk-hand .pc").count()) === 13, 25000));
    const tid = await U.evaluate(() => window.__woTest.activeTable());
    await U.evaluate(async (id) => window.__woTest.call("testRunTimeouts", { tableId: id, winnerUid: await window.__woTest.uid() }), tid);
    check("Batak: oyun bitti, sonuç iki ekranda da göründü", await until(async () => (await U.locator(".batak-over").count()) > 0 && (await V.locator(".batak-over").count()) > 0, 20000));
    await V.locator(".batak-over .ct-menu").tap();
    check("Batak: Menü ile ana ekrana dönüldü", await until(async () => (await V.locator(".batak-hub").count()) > 0, 8000));
    // Rastgele masa: Otur → bekleme odası → bilgisayarlarla başlar
    await V.locator(".batak-hub").tap(); await W(V, 400);
    await V.locator(".sosyete-sit").tap();
    check("Batak: Otur 4 kişilik çevrimiçi bekleme odasını açtı", await until(async () => (await V.locator(".online-lobby .lobby-seat").count()) === 4, 15000));
    await V.locator(".online-lobby .lobby-panel .primary").first().tap();
    check("Batak: masa bilgisayarlarla başladı", await until(async () => (await V.locator(".batak-game .bk-seat").count()) === 4, 20000));
    check("Batak çevrimiçi testinde tarayıcı hatası yok", !U.errors.length && !V.errors.length, [...U.errors, ...V.errors].slice(0, 2).join(" | "));
    for (const p of [U, V]) await p.context().close();
  }

  // ---- Oyundaki arkadaşa oyun isteği: "Oyunun bitince benimle oynar mısın?" → bitince masaya geçer ----
  {
    console.log("\n== Çevrimiçi: oyundaki arkadaşa oyun isteği (oyun bitince masasına geçer)");
    const P = await player(browser, "Pelin"), R = await player(browser, "Rıza");
    const rUid = await R.evaluate(() => window.__woTest.uid());
    await R.evaluate(() => window.__woTest.call("testSetStats", { played: 10, won: 5 }));
    // Rıza Uzay masasında oynuyor
    await R.locator(".uzay-duel-row").tap(); await W(R, 400);
    await R.locator(".duel-intro-ok").waitFor({ timeout: 3000 }).catch(() => {});
    if (await R.locator(".duel-intro-ok").count()) await R.locator(".duel-intro-ok").tap();
    await R.locator(".room-stake button").first().tap();
    await R.locator(".sosyete-sit").tap();
    await until(async () => (await R.locator(".waiting-seats, .online-lobby .lobby-felt").first().count()) > 0, 15000);
    await R.getByRole("button", { name: "Şimdi başlat" }).tap().catch(() => {});
    check("Rıza Uzay masasında oynuyor", await until(async () => (await R.locator(".uzay-game").count()) > 0, 20000));
    // Pelin (aynı seviye) Çiftetelli özel odası açar ve oyundaki Rıza'ya istek gönderir
    const sent = await P.evaluate(async (u) => {
      await window.__woTest.call("testSetStats", { played: 10, won: 5 });
      await window.__woTest.call("sendFriendRequest", { targetUid: u });
      const t = await window.__woTest.call("createPrivateTable", { type: "cifteozel100", lang: "tr", name: "Pelin" });
      return window.__woTest.call("inviteFriend", { tableId: t.tableId, friendUid: u }).then(() => "ok", (e) => e.details?.code ?? e.code);
    }, rUid);
    check("oyundaki arkadaşa istek gider", sent === "ok", sent);
    const strip = await until(async () => (await R.locator(".invite-strip").count()) > 0, 20000);
    const stripText = await R.locator(".invite-strip").innerText().catch(() => "");
    check("oyun sürerken şerit çıkar: 'Pelin: Oyunun bitince benimle Çiftetelli … oynar mısın?'", strip && /Pelin/.test(stripText) && /bitince/.test(stripText) && /Çiftetelli/.test(stripText), stripText);
    check("şerit oyunu durdurmaz (oyun ekranı açık)", (await R.locator(".uzay-game").count()) > 0);
    await R.locator(".invite-strip-yes").tap();
    check("kabul edince 'Pelin seni bekliyor' yazar", await until(async () => /seni bekliyor/.test(await R.locator(".invite-strip.accepted").innerText().catch(() => "")), 5000));
    // Rıza'nın oyunu biter → "Pelin masasına geç" penceresi, 9 sn sonra kendiliğinden geçer
    const tid = await R.evaluate(() => window.__woTest.activeTable());
    await R.evaluate(async (id) => window.__woTest.call("testRunTimeouts", { tableId: id, winnerUid: await window.__woTest.uid() }), tid);
    check("oyun bitince 'Pelin seni bekliyor · Pelin ile oyna' penceresi çıkar (sayaçlı)", await until(async () => /Pelin[^]*ile oyna \(\d\)/.test(await R.locator(".invite-go").innerText().catch(() => "")), 20000));
    check("sayaç bitince Rıza kendiliğinden Pelin'in Çiftetelli masasına geçer ve oyun başlar", await until(async () => (await R.locator(".cifte-game").count()) > 0 && /Pelin/.test(await R.locator(".ct-top .ct-seat-name").innerText().catch(() => "")), 25000));
    check("oyuna istek testinde tarayıcı hatası yok", !P.errors.length && !R.errors.length, [...P.errors, ...R.errors].slice(0, 2).join(" | "));
    for (const p of [P, R]) await p.context().close();
  }
  }

  await browser.close();
  console.log(fails ? `\n✗ ${fails} DENETİM BAŞARISIZ` : "\nHEPSİ GEÇTİ");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
