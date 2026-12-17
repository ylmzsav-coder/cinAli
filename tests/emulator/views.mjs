// Emülatöre karşı "Profiline bakanlar": bakış kaydı, gizli liste (kimlik gönderilmez), 100 çiple açma
// npx firebase emulators:exec --project demo-cinali --only auth,firestore,functions "node tests/emulator/views.mjs"
import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInAnonymously } from "firebase/auth";
import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";

async function client(name) {
  const app = initializeApp({ projectId: "demo-cinali", apiKey: "demo-key" }, name);
  const auth = getAuth(app); connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  const fns = getFunctions(app, "europe-west3"); connectFunctionsEmulator(fns, "127.0.0.1", 5001);
  const { user } = await signInAnonymously(auth);
  const call = (n, d) => httpsCallable(fns, n)(d).then((r) => r.data);
  await call("bootstrap", { name });
  return { uid: user.uid, name, call };
}
const BASE = "http://127.0.0.1:8080/v1/projects/demo-cinali/databases/(default)/documents";
const owner = { Authorization: "Bearer owner" };
const balance = async (u) => Number((await (await fetch(`${BASE}/wallets/${u.uid}`, { headers: owner })).json()).fields.balance.integerValue);
const errCode = (p) => p.then(() => "BAŞARI", (e) => e.details?.code ?? e.code);
let ok = true;
const check = (label, cond, extra = "") => { console.log(`${cond ? "✓" : "✗"} ${label}${extra ? " — " + extra : ""}`); if (!cond) ok = false; };

const A = await client("Ayla"), B = await client("Bekir"), C = await client("Can"), D = await client("Derya");

let v = await A.call("profileViews", {});
check("başta kimse bakmamış", v.list.length === 0 && v.total === 0 && v.price === 100);
await B.call("feedList", { uid: A.uid });
await B.call("feedList", { uid: A.uid });
await B.call("feedList", { uid: A.uid, before: Date.now() });
await C.call("feedList", { uid: A.uid });
await A.call("feedList", { uid: A.uid });
v = await A.call("profileViews", {});
check("iki kişi baktı; sayfalama ve kendi bakışım sayılmaz", v.list.length === 2 && v.total === 3, JSON.stringify(v));
check("en son bakan üstte (C)", v.list[0].count === 1 && v.list[1].count === 2);
check("gizli kayıtta kimlik, ad ve fotoğraf yok", v.list.every((x) => !x.revealed && !x.author && !("uid" in x) && typeof x.key === "string" && x.key.length >= 12), JSON.stringify(v.list));
check("kendi sayfamda toplam bakış sayısı", (await A.call("feedList", { uid: A.uid })).views === 3);
check("başkasının sayfasında toplam gönderilmez", (await B.call("feedList", { uid: A.uid })).views === undefined);
const most = await A.call("profileViews", { sort: "most" });
check("en çok sekmesi: çok bakan üstte (B, 3)", most.list[0].count === 3 && most.list[1].count === 1);

const before = await balance(A);
const keyB = most.list[0].key;
const r = await A.call("revealView", { key: keyB });
check("100 çiple açılır: ad ve kimlik gelir", r.author.name === "Bekir" && r.author.uid === B.uid);
check("bakiye 100 düşer", (await balance(A)) === before - 100, `${before} → ${await balance(A)}`);
await A.call("revealView", { key: keyB });
check("açılmış kaydı yeniden açmak ücret almaz", (await balance(A)) === before - 100);
v = await A.call("profileViews", { sort: "most" });
check("listede açılan kişi adıyla, diğeri gizli", v.list[0].revealed && v.list[0].author.name === "Bekir" && !v.list[1].revealed && !v.list[1].author);
check("başkasının anahtarı başka oyuncuda işe yaramaz", (await errCode(D.call("revealView", { key: v.list[1].key }))) === "badRequest");
await A.call("testSetWallet", { balance: 50 });
check("çip yetmezse açılmaz", (await errCode(A.call("revealView", { key: v.list[1].key }))) === "notEnoughChips" && (await balance(A)) === 50);
await A.call("blockPlayer", { targetUid: C.uid, name: "Can" });
check("engellenen oyuncu listede görünmez", (await A.call("profileViews", {})).list.length === 1);
await A.call("unblockPlayer", { targetUid: C.uid });
await C.call("deleteAccount", {});
check("hesabını silen oyuncunun bakışı listeden kalkar", (await A.call("profileViews", {})).list.length === 1);

console.log(ok ? "\nHEPSİ GEÇTİ" : "\nHATA VAR");
process.exit(ok ? 0 : 1);
