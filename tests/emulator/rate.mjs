// Emülatöre karşı Sosyete giriş şartı (başarı oranı %76) ve sunucuda tutulan oyun sayıları:
// node tests/emulator/rate.mjs
import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInAnonymously } from "firebase/auth";
import { connectFirestoreEmulator, doc, getDoc, getFirestore } from "firebase/firestore";
import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";
let ok = true;
const check = (l, c, x = "") => { console.log(`${c ? "✓" : "✗"} ${l}${x ? " — " + x : ""}`); if (!c) ok = false; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function client(name) {
  const app = initializeApp({ projectId: "demo-cinali", apiKey: "demo-key" }, name);
  const auth = getAuth(app); connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  const db = getFirestore(app); connectFirestoreEmulator(db, "127.0.0.1", 8080);
  const fns = getFunctions(app, "europe-west3"); connectFunctionsEmulator(fns, "127.0.0.1", 5001);
  const { user } = await signInAnonymously(auth);
  const call = (n, d) => httpsCallable(fns, n)(d).then((r) => r.data);
  await call("bootstrap", { name });
  const balance = async () => (await getDoc(doc(db, "wallets", user.uid))).data().balance;
  const counts = async () => { const d = (await getDoc(doc(db, "users", user.uid))).data() ?? {}; return [d.gamesPlayed ?? 0, d.gamesWon ?? 0]; };
  return { uid: user.uid, db, call, balance, counts };
}
const err = (p) => p.then(() => ({ code: "BAŞARI" }), (e) => ({ code: e.details?.code ?? e.code, params: e.details?.params ?? {} }));
const lang = "tr";

// 1) Yeni oyuncu (hiç oyun yok, %0): Sosyete'ye oturamaz, Çayhane serbest
const N = await client("Nihat");
const b0 = await N.balance();
const e0 = await err(N.call("joinTable", { type: "usta", lang, name: "Nihat" }));
check("yeni oyuncu (%0) Sosyete'ye oturamaz: rateTooLow", e0.code === "rateTooLow" && e0.params.need === 76 && e0.params.rate === 0, JSON.stringify(e0));
check("reddedilince çip kesilmez", (await N.balance()) === b0);

// 2) %75 (4 oyunda 3): üç Sosyete masasının hiçbirine oturamaz
const L = await client("Leyla");
await L.call("testPurchase", { chips: 15000, productId: "wordokey_cip_15k" });
await L.call("testSetStats", { played: 4, won: 3 });
for (const type of ["usta", "usta2", "usta5"]) {
  const e = await err(L.call("joinTable", { type, lang, name: "Leyla" }));
  check(`%75 oyuncu ${type} masasına oturamaz`, e.code === "rateTooLow" && e.params.rate === 75 && e.params.played === 4 && e.params.won === 3, JSON.stringify(e));
}

// 3) %76 (25 oyunda 19): oturur, giriş alınır
const H = await client("Hande");
await H.call("testSetStats", { played: 25, won: 19 });
const hb = await H.balance();
const hj = await H.call("joinTable", { type: "usta", lang, name: "Hande" });
check("%76 oyuncu Sosyete'ye oturur, 100 giriş alınır", !!hj.tableId && (await H.balance()) === hb - 100);
await H.call("leaveTable", { tableId: hj.tableId }); // başlamamış masadan kalkınca iade, oyun sayılmaz
check("başlamamış masadan kalkmak oyun sayılmaz", JSON.stringify(await H.counts()) === "[25,19]", JSON.stringify(await H.counts()));

// 4) Oyun sürerken masadan kalkan yenilmiş sayılır: 25/19 → 26/19 (%73) → Sosyete kapanır
// (%76 Sosyete oyuncusu Çayhane'ye oturamaz; bir alt grup Fifty Cent'te oynar)
const cj = await H.call("joinTable", { type: "ozel2", lang, name: "Hande" });
await H.call("startTable", { tableId: cj.tableId });
await H.call("leaveTable", { tableId: cj.tableId });
check("oyun sürerken kalkmak yenilgi sayılır (26 oyun, 19 galibiyet)", JSON.stringify(await H.counts()) === "[26,19]", JSON.stringify(await H.counts()));
const e4 = await err(H.call("joinTable", { type: "usta", lang, name: "Hande" }));
check("oranı %73'e düşen oyuncu artık Sosyete'ye oturamaz", e4.code === "rateTooLow" && e4.params.rate === 73, JSON.stringify(e4));

// 5) Oyun sonu sunucuda sayılır: bitiren kazanır, diğerleri kaybeder; kimse bitiremezse sayılmaz
const P = await client("Pınar");
const [p0, w0] = await P.counts();
const pj = await P.call("joinTable", { type: "caylak", lang, name: "Pınar" });
await P.call("startTable", { tableId: pj.tableId });
for (let k = 0; k < 400; k++) {
  const t = (await getDoc(doc(P.db, "tables", pj.tableId))).data();
  if (t.status !== "playing") break;
  const view = JSON.parse(t.view);
  if (t.seats[view.current]?.uid !== P.uid) { await sleep(50); continue; }
  if (view.phase === "draw") await P.call("act", { tableId: pj.tableId, action: { type: "drawDeck" } });
  const hand = (await getDoc(doc(P.db, "tables", pj.tableId, "hands", P.uid))).data();
  const tile = hand.rack.find((x) => x.letter !== null) ?? hand.rack[0];
  await P.call("act", { tableId: pj.tableId, action: { type: "discard", tileId: tile.id } });
}
const end = (await getDoc(doc(P.db, "tables", pj.tableId))).data();
const v = JSON.parse(end.view);
const [p1, w1] = await P.counts();
const reason = v.lastResult?.reason, winner = v.lastResult?.winner;
const expect = reason === "deckEmpty" ? [p0, w0] : winner === 0 ? [p0 + 1, w0 + 1] : [p0 + 1, w0];
check("oyun sonu sunucuda doğru sayılır", end.status === "finished" && p1 === expect[0] && w1 === expect[1], `bitiş ${reason}, bitiren ${winner}, sayılar ${p0}/${w0} → ${p1}/${w1}`);

// 6) Oyuncu kendi sayılarını değiştiremez (yalnızca sunucu yazar)
const { setDoc } = await import("firebase/firestore");
const w = await setDoc(doc(L.db, "users", L.uid), { gamesPlayed: 1, gamesWon: 1 }, { merge: true }).then(() => "YAZILDI!", (e) => e.code);
check("oyuncu başarı sayılarını kendisi yazamaz", w === "permission-denied", w);

// 7) Sosyete sohbetli masa: %76+ oyuncular ücretsiz yazışır küfür filtresi uygulanır
{
  const S = await client("Selim"), T = await client("Tuba");
  for (const c of [S, T]) { await c.call("testSetStats", { played: 10, won: 9 }); await c.call("heartbeat", { name: "x", adult: true }); }
  const sj = await S.call("joinTable", { type: "usta", lang: "it", name: "Selim" });
  const tj = await T.call("joinTable", { type: "usta", lang: "it", name: "Tuba" });
  await S.call("startTable", { tableId: sj.tableId });
  check("Sosyete'deki iki oyuncu aynı masada", sj.tableId === tj.tableId);
  const r1 = await S.call("sendText", { tableId: sj.tableId, text: "merhaba, iyi oyunlar", uiLang: "tr" });
  check("Sosyete'de serbest yazışma", r1.ok === true, JSON.stringify(r1));
  const r2 = await T.call("sendText", { tableId: sj.tableId, text: "siktir git", uiLang: "tr" });
  check("Sosyete'de küfür filtresi: mesaj gönderilmez", r2.ok === false && r2.blocked === true, JSON.stringify(r2));
  const r3 = await err(T.call("sendText", { tableId: sj.tableId, text: "ot satıyorum, ucuz esrar", uiLang: "tr" }));
  check("Sosyete'de yasa dışı içerik engellenir", r3.code !== "BAŞARI", JSON.stringify(r3));
  // 18 yaş altı oyuncu Sosyete'de oynar ama yazamaz
  const K = await client("Kaan");
  await K.call("testSetStats", { played: 10, won: 9 }); await K.call("heartbeat", { name: "Kaan", adult: false });
  const kj = await K.call("joinTable", { type: "usta", lang: "pt", name: "Kaan" });
  await K.call("startTable", { tableId: kj.tableId });
  const r4 = await err(K.call("sendText", { tableId: kj.tableId, text: "merhaba", uiLang: "tr" }));
  check("18 yaş altı Sosyete'de oynar ama yazamaz", !!kj.tableId && r4.code === "chatAdultOnly", JSON.stringify(r4));
  // Çayhane ve Teke Tek'te serbest yazışma yok
  for (const type of ["caylak", "ozel2"]) {
    // Yetişkin oyuncu Teke Tek ve Çayhane'de de yazışamaz (seviye sınırı: Çayhane için %20, Fifty Cent için %60)
    const C = await client("Cem" + type);
    await C.call("heartbeat", { name: "Cem", adult: true });
    await C.call("testSetStats", type === "caylak" ? { played: 10, won: 2 } : { played: 10, won: 6 });
    const cj = await C.call("joinTable", { type, lang: "fr", name: "Cem" });
    await C.call("startTable", { tableId: cj.tableId });
    const r = await err(C.call("sendText", { tableId: cj.tableId, text: "merhaba", uiLang: "tr" }));
    // Çayhane'de serbest yazışma yok; Fifty Cent'te (%50+) var
    if (type === "caylak") check("Yetişkin oyuncu Çayhane'de yazışamaz (sohbet yok)", r.code === "chatRoomOnly", JSON.stringify(r));
    else check("Yetişkin oyuncu Fifty Cent'te yazışabilir (ücretsiz sohbet)", r.code === "BAŞARI", JSON.stringify(r));
  }
}
// 8) Teke Tek giriş şartı: başarı oranı en az %50 (açık masa, özel masa kurma ve davetle katılma)
{
  const Y = await client("Yeni");
  const ey = await err(Y.call("joinTable", { type: "ozel2", lang, name: "Yeni" }));
  check("yeni oyuncu (%0) Teke Tek'e oturamaz: rateTooLowOzel", ey.code === "rateTooLowOzel" && ey.params.need === 50 && ey.params.rate === 0, JSON.stringify(ey));
  const D = await client("Derya");
  await D.call("testPurchase", { chips: 5000, productId: "wordokey_cip_5k" });
  await D.call("testSetStats", { played: 100, won: 49 });
  for (const type of ["ozel2", "ozel2u", "ozel2b"]) {
    const e = await err(D.call("joinTable", { type, lang, name: "Derya" }));
    check(`%49 oyuncu ${type} masasına oturamaz`, e.code === "rateTooLowOzel" && e.params.rate === 49, JSON.stringify(e));
  }
  const ep = await err(D.call("createPrivateTable", { type: "ozel2", lang, name: "Derya" }));
  check("%49 oyuncu Teke Tek özel masası (arkadaşla) kuramaz", ep.code === "rateTooLowOzel", JSON.stringify(ep));
  const cj = await D.call("joinTable", { type: "carli", lang: "de", name: "Derya" });
  check("%49 oyuncu Çarli'ye oturabilir", !!cj.tableId);
  await D.call("leaveTable", { tableId: cj.tableId });
  // Davetle katılma: %50 kurar, %49 davetli katılamaz
  const E = await client("Ece");
  await E.call("testSetStats", { played: 2, won: 1 });
  const pt = await E.call("createPrivateTable", { type: "ozel2", lang, name: "Ece" });
  check("%50 oyuncu Teke Tek özel masası kurabilir", !!pt.code, JSON.stringify(pt));
  const ej = await err(D.call("joinPrivateTable", { code: pt.code, name: "Derya" }));
  check("%49 oyuncu davet koduyla da Teke Tek'e katılamaz", ej.code === "rateTooLowOzel", JSON.stringify(ej));
  const F = await client("Fatih");
  await F.call("testSetStats", { played: 2, won: 1 });
  const fb = await F.balance();
  const fj = await F.call("joinTable", { type: "ozel2", lang: "es", name: "Fatih" });
  check("%50 oyuncu Teke Tek'e oturur, 100 giriş alınır", !!fj.tableId && (await F.balance()) === fb - 100);
}
// 9) Hamle süresi sunucuda: Çayhane ve Fifty Cent 47 sn, Sosyete 38 sn
{
  for (const type of ["caylak", "ozel2", "usta"]) {
    const U = await client("Süre" + type);
    // Seviye sınırı: masaya uygun oran (Çayhane %20, Fifty Cent %60, Sosyete %90)
    await U.call("testSetStats", type === "caylak" ? { played: 10, won: 2 } : type === "ozel2" ? { played: 10, won: 6 } : { played: 10, won: 9 });
    const j = await U.call("joinTable", { type, lang: "en", name: "Süre" });
    await U.call("startTable", { tableId: j.tableId });
    const tb = (await getDoc(doc(U.db, "tables", j.tableId))).data();
    const left = Math.round((tb.deadline - Date.now()) / 1000);
    const want = type === "usta" ? 38 : 47;
    check(`${type}: hamle süresi ${want} sn (sunucu)`, left > want - 8 && left <= want, `${left} sn`);
    await U.call("leaveTable", { tableId: j.tableId });
  }
}
// 10) Çarli giriş şartı: başarı oranı en az %31 (altındakiler Çayhane'de oynar)
{
  const G = await client("Gül");
  await G.call("testSetStats", { played: 10, won: 3 });
  for (const type of ["carli", "carli2", "carli3"]) {
    const e = await err(G.call("joinTable", { type, lang, name: "Gül" }));
    check(`%30 oyuncu ${type} masasına oturamaz: rateTooLowCarli`, e.code === "rateTooLowCarli" && e.params.need === 31 && e.params.rate === 30, JSON.stringify(e));
  }
  const gc = await G.call("joinTable", { type: "caylak", lang: "pt", name: "Gül" });
  check("%30 oyuncu Çayhane'de oynar", !!gc.tableId);
  const H2 = await client("Hilal");
  await H2.call("testSetStats", { played: 100, won: 31 });
  const hb2 = await H2.balance();
  const hj2 = await H2.call("joinTable", { type: "carli2", lang: "pt", name: "Hilal" });
  check("%31 oyuncu Çarli 500'e oturur, 500 giriş alınır", !!hj2.tableId && (await H2.balance()) === hb2 - 500);
}
// Seviye sınırı (üst sınır): oyuncu yalnızca kendi seviyesinin masasında ve bir alt grupta oynar; Çarli oyuncusu Çayhane'ye oturamaz
{
  const S = await client("Sedat"); // Sosyete oyuncusu (%90)
  await S.call("testPurchase", { chips: 15000, productId: "wordokey_cip_15k" });
  await S.call("testSetStats", { played: 100, won: 90 });
  const sb = await S.balance();
  for (const type of ["caylak", "caylak25", "caylak50", "carli", "carli2", "carli3"]) {
    const e = await err(S.call("joinTable", { type, lang: "tr", name: "Sedat" }));
    check(`Sosyete oyuncusu (%90) ${type} masasına oturamaz: rateTooHigh`, e.code === "rateTooHigh" && e.params.rate === 90, JSON.stringify(e));
  }
  check("reddedilince Sosyete oyuncusunun çipi kesilmez", (await S.balance()) === sb);
  const so = await S.call("joinTable", { type: "ozel2", lang: "tr", name: "Sedat" });
  check("Sosyete oyuncusu bir alt grup Fifty Cent'e oturur", !!so.tableId);
  await S.call("leaveTable", { tableId: so.tableId });
  const su = await S.call("joinTable", { type: "usta", lang: "tr", name: "Sedat" });
  check("Sosyete oyuncusu kendi masası Sosyete'ye oturur", !!su.tableId);
  await S.call("leaveTable", { tableId: su.tableId });

  const F = await client("Fikret"); // Fifty Cent oyuncusu (%60)
  await F.call("testPurchase", { chips: 15000, productId: "wordokey_cip_15k" });
  await F.call("testSetStats", { played: 100, won: 60 });
  for (const type of ["caylak", "caylak25", "caylak50"]) {
    const e = await err(F.call("joinTable", { type, lang: "tr", name: "Fikret" }));
    check(`Fifty Cent oyuncusu (%60) ${type} masasına oturamaz: rateTooHigh`, e.code === "rateTooHigh" && e.params.rate === 60, JSON.stringify(e));
  }
  const fc = await F.call("joinTable", { type: "carli", lang: "tr", name: "Fikret" });
  check("Fifty Cent oyuncusu bir alt grup Çarli'ye oturur", !!fc.tableId);
  await F.call("leaveTable", { tableId: fc.tableId });
  const fo = await F.call("joinTable", { type: "ozel2", lang: "tr", name: "Fikret" });
  check("Fifty Cent oyuncusu kendi masası Fifty Cent'e oturur", !!fo.tableId);
  await F.call("leaveTable", { tableId: fo.tableId });
  check("Fifty Cent oyuncusu Sosyete'ye oturamaz (alt sınır %76)", (await err(F.call("joinTable", { type: "usta", lang: "tr", name: "Fikret" }))).code === "rateTooLow");

  const K = await client("Kamil"); // Çarli oyuncusu (%40)
  await K.call("testSetStats", { played: 100, won: 40 });
  for (const type of ["caylak", "caylak25", "caylak50"]) {
    const e = await err(K.call("joinTable", { type, lang: "tr", name: "Kamil" }));
    check(`Çarli oyuncusu (%40) ${type} masasına oturamaz: rateTooHigh`, e.code === "rateTooHigh" && e.params.rate === 40, JSON.stringify(e));
  }
  const kk = await K.call("joinTable", { type: "carli", lang: "tr", name: "Kamil" });
  check("Çarli oyuncusu kendi masası Çarli'ye oturur", !!kk.tableId);
  await K.call("leaveTable", { tableId: kk.tableId });

  // Yeni oyuncu koruması: ilk 10 oyunda sınır yok
  const N1 = await client("Nevin");
  await N1.call("testSetStats", { played: 9, won: 9 }); // %100 ama 9 oyun
  const n1 = await N1.call("joinTable", { type: "caylak25", lang: "tr", name: "Nevin" });
  check("yeni oyuncu koruması: 9 oyunda %100 olan oyuncu Çayhane'ye oturur (sınır 10 oyundan sonra)", !!n1.tableId);
  await N1.call("leaveTable", { tableId: n1.tableId });
  await N1.call("testSetStats", { played: 10, won: 10 });
  const e10 = await err(N1.call("joinTable", { type: "caylak25", lang: "tr", name: "Nevin" }));
  check("10. oyundan sonra sınır başlar: %100 oyuncu Çayhane'ye oturamaz", e10.code === "rateTooHigh", JSON.stringify(e10));
  // Oran düşünce alt masalar yeniden açılır
  await S.call("testSetStats", { played: 100, won: 20 });
  const sc = await S.call("joinTable", { type: "caylak", lang: "tr", name: "Sedat" });
  check("oranı %20'ye düşen eski Sosyete oyuncusu Çayhane'ye yeniden oturur", !!sc.tableId);
}
console.log(ok ? "\nHEPSİ GEÇTİ" : "\nHATA VAR");
process.exit(ok ? 0 : 1);
