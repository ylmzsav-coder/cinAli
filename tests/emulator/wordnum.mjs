// Emülatöre karşı Kök Değeri sayfası: beğeni, herkese açık yorumlar, filtreler, şikâyet ve yönetici silme
// node tests/emulator/wordnum.mjs
import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInAnonymously } from "firebase/auth";
import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";

let ok = true;
const check = (l, c, x = "") => { console.log(`${c ? "✓" : "✗"} ${l}${x ? " — " + x : ""}`); if (!c) ok = false; };
const errCode = (p) => p.then(() => "BAŞARI", (e) => e.details?.code ?? e.code);
async function client(name) {
  const app = initializeApp({ projectId: "demo-cinali", apiKey: "demo-key" }, name);
  const auth = getAuth(app); connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  const fns = getFunctions(app, "europe-west3"); connectFunctionsEmulator(fns, "127.0.0.1", 5001);
  const { user } = await signInAnonymously(auth);
  const call = (n, d) => httpsCallable(fns, n)(d).then((r) => r.data);
  await call("bootstrap", { name });
  await call("heartbeat", { name, adult: true });
  return { uid: user.uid, name, call };
}
const BASE = "http://127.0.0.1:8080/v1/projects/demo-cinali/databases/(default)/documents";
const owner = { Authorization: "Bearer owner", "Content-Type": "application/json" };
const put = (path, fields) => fetch(`${BASE}/${path}`, { method: "PATCH", headers: owner, body: JSON.stringify({ fields }) }).then((r) => r.json());
const del = (path) => fetch(`${BASE}/${path}`, { method: "DELETE", headers: owner });
// Hız sınırını test için sıfırla (30 sn beklemeden)
const resetRate = (uid) => del(`wordnumRate/${uid}`);

const A = await client("Ayşe"), B = await client("Bora"), C = await client("Can"), D = await client("Deniz"), Y = await client("Yönetici");

// Beğeni
const f0 = await A.call("wordNumFeed", {});
const base = f0.likes;
check("ilk açılışta beğenmemiş", f0.liked === false);
let r = await A.call("wordNumLike", { on: true });
check("beğeni +1", r.likes === base + 1 && r.liked === true, `${base} → ${r.likes}`);
r = await A.call("wordNumLike", { on: true });
check("aynı oyuncu ikinci kez sayılmaz", r.likes === base + 1);
r = await B.call("wordNumLike", { on: true });
check("başka oyuncu +1", r.likes === base + 2);
r = await A.call("wordNumLike", { on: false });
check("beğeniyi geri alınca -1", r.likes === base + 1 && r.liked === false);
check("akışta beğeni durumu", (await B.call("wordNumFeed", {})).liked === true && (await A.call("wordNumFeed", {})).liked === false);

// Yorum
r = await A.call("wordNumComment", { text: "  Enerji üçlüsü   harika bir tespit!  ", uiLang: "tr" });
check("yorum yayımlandı", r.ok === true);
let feed = await B.call("wordNumFeed", {});
check("yorum herkese görünür (ad, metin; boşluklar düzeltilmiş)", feed.list[0]?.name === "Ayşe" && feed.list[0]?.text === "Enerji üçlüsü harika bir tespit!" && feed.list[0]?.mine === false, JSON.stringify(feed.list[0]));
check("kendi yorumu 'benim' işaretli", (await A.call("wordNumFeed", {})).list[0]?.mine === true);
check("yorum sayısı", feed.comments >= 1);
check("30 sn dolmadan ikinci yorum: çok hızlı", (await errCode(A.call("wordNumComment", { text: "bir daha" }))) === "tooFast");
check("küfürlü yorum yayımlanmaz", (await errCode(B.call("wordNumComment", { text: "bu ne amk", uiLang: "tr" }))) === "commentBlocked");
check("bağlantılı yorum yayımlanmaz", (await errCode(B.call("wordNumComment", { text: "bakın www.ornek.com" }))) === "noLinks");
check("boş yorum geçersiz", (await errCode(B.call("wordNumComment", { text: "   " }))) === "badRequest");
check("1.000 karakterden uzun yorum geçersiz", (await errCode(B.call("wordNumComment", { text: "a".repeat(1001) }))) === "textTooLong");
feed = await C.call("wordNumFeed", {});
check("engellenen yorumlar listede yok", !feed.list.some((c) => /amk|ornek/.test(c.text)));
// Günde en fazla 5
for (let i = 0; i < 4; i++) { await resetRate(A.uid).catch(() => {}); }
let daily = "";
{
  // 5 yorum hakkı: ilki yukarıda yazıldı; hız kaydını gün içinde tutarak son tarihi geriye al
  for (let i = 0; i < 5; i++) {
    await put(`wordnumRate/${C.uid}`, { last: { integerValue: "0" }, dayStart: { integerValue: String(Date.now()) }, count: { integerValue: String(i) } });
    daily = await errCode(C.call("wordNumComment", { text: `Yorum ${i + 1}` }));
  }
  await put(`wordnumRate/${C.uid}`, { last: { integerValue: "0" }, dayStart: { integerValue: String(Date.now()) }, count: { integerValue: "5" } });
  check("günde en fazla 5 yorum", daily === "BAŞARI" && (await errCode(C.call("wordNumComment", { text: "altıncı" }))) === "commentDailyLimit");
}

// Şikâyet: 3 farklı oyuncu → gizlenir
feed = await A.call("wordNumFeed", {});
const target = feed.list.find((c) => c.text === "Yorum 5");
check("kendi yorumunu şikâyet edemez", (await errCode(C.call("wordNumReport", { id: target.id }))) === "badRequest");
await A.call("wordNumReport", { id: target.id });
await A.call("wordNumReport", { id: target.id }); // aynı oyuncu ikinci kez sayılmaz
await B.call("wordNumReport", { id: target.id });
check("2 şikâyette hâlâ görünür", (await D.call("wordNumFeed", {})).list.some((c) => c.id === target.id));
r = await D.call("wordNumReport", { id: target.id });
check("3 farklı şikâyette gizlenir", r.hidden === true && !(await D.call("wordNumFeed", {})).list.some((c) => c.id === target.id));

// Yönetici silme
const t2 = (await A.call("wordNumFeed", {})).list.find((c) => c.text === "Yorum 4");
check("yönetici olmayan silemez", (await errCode(B.call("wordNumDelete", { id: t2.id }))) === "adminOnly");
await put("config/admins", { uids: { arrayValue: { values: [{ stringValue: Y.uid }] } } });
check("akışta yönetici bilgisi", (await Y.call("wordNumFeed", {})).admin === true && (await A.call("wordNumFeed", {})).admin === false);
check("yönetici siler", (await Y.call("wordNumDelete", { id: t2.id })).ok === true && !(await A.call("wordNumFeed", {})).list.some((c) => c.id === t2.id));

// Engelli hesap
await put(`users/${D.uid}`, { banned: { booleanValue: true } });
check("engelli hesap yorum yazamaz", (await errCode(D.call("wordNumComment", { text: "merhaba" }))) === "accountBanned");

console.log(ok ? "\nHEPSİ GEÇTİ" : "\nBAŞARISIZ");
process.exit(ok ? 0 : 1);
