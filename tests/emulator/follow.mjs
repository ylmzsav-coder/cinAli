// Emülatöre karşı Akış oyuncu kartı: Takipçiler (onu arkadaş listesine ekleyenler) ve Takip (kendi listesi)
// npx firebase emulators:exec --project demo-cinali --only auth,firestore,functions "node tests/emulator/follow.mjs"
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
  await call("heartbeat", { name, adult: true });
  return { uid: user.uid, name, call };
}
const BASE = "http://127.0.0.1:8080/v1/projects/demo-cinali/databases/(default)/documents";
const owner = { Authorization: "Bearer owner" };
const exists = async (path) => (await fetch(`${BASE}/${path}`, { headers: owner })).status === 200;
let ok = true;
const check = (label, cond, extra = "") => { console.log(`${cond ? "✓" : "✗"} ${label}${extra ? " — " + extra : ""}`); if (!cond) ok = false; };
const counts = async (viewer, who) => { const r = await viewer.call("feedList", { uid: who.uid }); return `${r.followers}/${r.following}`; };

const A = await client("Ali"), B = await client("Banu"), C = await client("Cem"), D = await client("Dila"), E = await client("Ece");

check("yeni oyuncu: 0 takipçi / 0 takip", (await counts(B, A)) === "0/0");
check("kendi sayfasında da aynı sayılar", (await counts(A, A)) === "0/0");

await B.call("sendFriendRequest", { targetUid: A.uid });
check("B, A'yı ekleyince A: 1 takipçi", (await counts(C, A)) === "1/0");
check("B'nin takip sayısı 1", (await counts(C, B)) === "0/1");
await B.call("sendFriendRequest", { targetUid: A.uid });
check("aynı kişiyi ikinci kez eklemek iki kez sayılmaz", (await counts(C, A)) === "1/0");

await A.call("sendFriendRequest", { targetUid: B.uid });
check("karşılıklı ekleme: A 1/1, B 1/1", (await counts(C, A)) === "1/1" && (await counts(C, B)) === "1/1");

await C.call("sendFriendRequest", { targetUid: A.uid });
await D.call("sendFriendRequest", { targetUid: A.uid });
await A.call("sendFriendRequest", { targetUid: E.uid });
check("üç kişi ekledi, A iki kişiyi ekledi: A 3/2", (await counts(E, A)) === "3/2");
{
  const names = (r) => r.list.map((x) => x.name).sort().join(",");
  const fol = await E.call("followList", { uid: A.uid, kind: "followers" });
  check("takipçi listesi: onu ekleyenler", names(fol) === "Banu,Cem,Dila", names(fol));
  const ing = await E.call("followList", { uid: A.uid, kind: "following" });
  check("takip listesi: kendi listesindekiler", names(ing) === "Banu,Ece", names(ing));
  check("listede seviye ve fotoğraf alanları var", fol.list.every((x) => typeof x.rate === "number" && "photo" in x && x.uid));
  await E.call("blockPlayer", { targetUid: C.uid, name: "Cem" });
  check("engellediği oyuncu listede görünmez", names(await E.call("followList", { uid: A.uid, kind: "followers" })) === "Banu,Dila");
  await E.call("unblockPlayer", { targetUid: C.uid });
  check("kimsesi olmayan oyuncunun listesi boş", (await A.call("followList", { uid: D.uid, kind: "followers" })).list.length === 0);
}

const all = await C.call("feedList", {});
check("genel akışta sayı gönderilmez", all.followers == null && all.following == null);
const page2 = await C.call("feedList", { uid: A.uid, before: Date.now() });
check("sayfanın devamında (sayfalama) sayı tekrar gönderilmez", page2.followers == null);

await C.call("removeFriend", { friendUid: A.uid });
check("C listesinden çıkarınca A: 2 takipçi", (await counts(E, A)) === "2/2");
await A.call("removeFriend", { friendUid: E.uid });
check("A, E'yi çıkarınca A: 1 takip", (await counts(E, A)) === "2/1");

await A.call("blockPlayer", { targetUid: D.uid, name: "Dila" });
check("A, D'yi engelleyince D'nin eklemesi düşer: A 1/1", (await counts(B, A)) === "1/1");
await A.call("unblockPlayer", { targetUid: D.uid });

// Hesap silinince: E, A'yı ekler, A da E'yi ekler; E hesabını siler
await E.call("sendFriendRequest", { targetUid: A.uid });
await A.call("sendFriendRequest", { targetUid: E.uid });
check("hesap silinmeden önce A: 2/2", (await counts(B, A)) === "2/2");
await E.call("deleteAccount", {});
check("silinen hesap A'nın sayılarından düşer: A 1/1", (await counts(B, A)) === "1/1");
check("silinen hesabın kayıtları veritabanında kalmaz", !(await exists(`users/${E.uid}/friends/${A.uid}`)) && !(await exists(`users/${A.uid}/friends/${E.uid}`)));
// Tek taraflı: A, C'yi ekler (C, A'yı eklemez); C hesabını siler: A'nın listesindeki kaydı da silinir
await A.call("sendFriendRequest", { targetUid: C.uid });
check("tek taraflı eklemede A: 1/2", (await counts(B, A)) === "1/2");
await C.call("deleteAccount", {});
check("tek taraflı eklenen hesap silinince A: 1/1", (await counts(B, A)) === "1/1" && !(await exists(`users/${A.uid}/friends/${C.uid}`)));

console.log(ok ? "\nHEPSİ GEÇTİ" : "\nHATA VAR");
process.exit(ok ? 0 : 1);
