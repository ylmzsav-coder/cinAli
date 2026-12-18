// Emülatöre karşı telefon bildirimleri (Firebase Cloud Messaging): cihaz adresi kaydı/silme, hesap değişince
// adres yeni hesaba geçer; oyun isteği, bekleyen oyunda "sıra sende", oyun sonucu (36 saat) ve takip bildirimi.
// Emülatörde gerçek gönderim yapılmaz: mesajlar pushLog'a yazılır.
// npx firebase emulators:exec --project demo-cinali --only auth,firestore,functions "node tests/emulator/push.mjs"
import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInAnonymously } from "firebase/auth";
import { connectFirestoreEmulator, doc, getDoc, getFirestore } from "firebase/firestore";
import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";

let n = 0;
async function client(name) {
  const app = initializeApp({ projectId: "demo-cinali", apiKey: "demo-key" }, `${name}-${n++}`);
  const auth = getAuth(app); connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  const db = getFirestore(app); connectFirestoreEmulator(db, "127.0.0.1", 8080);
  const fns = getFunctions(app, "europe-west3"); connectFunctionsEmulator(fns, "127.0.0.1", 5001);
  const { user } = await signInAnonymously(auth);
  const call = (n, d) => httpsCallable(fns, n)(d).then((r) => r.data);
  await call("bootstrap", { name });
  await call("heartbeat", { name, adult: true });
  return { uid: user.uid, name, db, call };
}
const BASE = "http://127.0.0.1:8080/v1/projects/demo-cinali/databases/(default)/documents";
const owner = { Authorization: "Bearer owner", "Content-Type": "application/json" };
const val = (f) => f?.stringValue ?? f?.integerValue ?? null;
async function logs() {
  const r = await (await fetch(`${BASE}/pushLog?pageSize=300`, { headers: owner })).json();
  return (r.documents ?? []).map((d) => ({ uid: val(d.fields.uid), token: val(d.fields.token), kind: val(d.fields.kind), title: val(d.fields.title), body: val(d.fields.body), tableId: val(d.fields.data?.mapValue?.fields?.tableId) }));
}
async function waitFor(fn, ms = 15000) { const end = Date.now() + ms; while (Date.now() < end) { const x = fn(await logs()); if (x) return x; await new Promise((r) => setTimeout(r, 300)); } return null; }
const tokens = async (uid) => {
  const r = await (await fetch(`${BASE}:runQuery`, { method: "POST", headers: owner, body: JSON.stringify({ structuredQuery: { from: [{ collectionId: "pushTokens" }], where: { fieldFilter: { field: { fieldPath: "uid" }, op: "EQUAL", value: { stringValue: uid } } } } }) })).json();
  return r.filter((x) => x.document).map((x) => x.document.name.split("/").pop());
};
let ok = true;
const check = (label, cond, extra = "") => { console.log(`${cond ? "✓" : "✗"} ${label}${extra ? " — " + extra : ""}`); if (!cond) ok = false; };

const A = await client("Ayten"), B = await client("Berk"), C = await client("Cemal");
// İstemci pushTokens'ı okuyamaz
check("istemci cihaz adreslerini okuyamaz", await getDoc(doc(A.db, "pushTokens", "tokA")).then(() => false, () => true));
await A.call("setPushToken", { token: "tokA", lang: "tr" });
await B.call("setPushToken", { token: "tokB", lang: "en" });
check("cihaz adresi kaydedilir", (await tokens(A.uid)).join() === "tokA" && (await tokens(B.uid)).join() === "tokB");
for (let i = 0; i < 6; i++) await C.call("setPushToken", { token: `tokC${i}`, lang: "tr" });
check("bir hesapta en çok 5 cihaz (en eskisi düşer)", (await tokens(C.uid)).length === 5 && !(await tokens(C.uid)).includes("tokC0"));
await C.call("setPushToken", { token: "tokC5", on: false });
check("Bildirimler kapatılınca cihaz silinir", !(await tokens(C.uid)).includes("tokC5") && (await tokens(C.uid)).length === 4);
await C.call("setPushToken", { token: "tokC4", lang: "tr" });
await A.call("setPushToken", { token: "tokC4", lang: "tr" });
check("aynı telefonda hesap değişince adres yeni hesaba geçer", (await tokens(A.uid)).includes("tokC4") && !(await tokens(C.uid)).includes("tokC4"));
await A.call("setPushToken", { token: "tokC4", on: false });
await C.call("setPushToken", { token: "tokA", on: false });
check("başkasının adresi silinemez", (await tokens(A.uid)).includes("tokA"));

// Takip bildirimi
await A.call("sendFriendRequest", { targetUid: B.uid });
const f = await waitFor((l) => l.find((x) => x.uid === B.uid && x.kind === "follow"));
check("takip edilince telefona bildirim (alıcının dilinde)", f && f.token === "tokB" && /Ayten/.test(f.body) && /follow/i.test(f.body), JSON.stringify(f));

// Bekleyen oyun isteği
const res = await A.call("createPrivateTable", { type: "caylakozel25", lang: "tr", name: "Ayten", async: true });
await A.call("inviteFriend", { tableId: res.tableId, friendUid: B.uid });
const inv = await waitFor((l) => l.find((x) => x.uid === B.uid && x.kind === "invite"));
check("oyun isteği bildirimi", inv && inv.tableId === res.tableId && /Ayten/.test(inv.body) && /Tea House 25/.test(inv.body), JSON.stringify(inv));

// B kabul eder: ilk hamle B'de; kabul edene "sıra sende" gitmez
await B.call("joinPrivateTable", { code: res.code, name: "Berk" });
const tbl = async () => (await getDoc(doc(A.db, "tables", res.tableId))).data();
let t = await tbl();
check("ilk hamle kabul edende", t.turnUid === B.uid);
const view = JSON.parse(t.view);
if (view.phase === "draw") await B.call("act", { tableId: res.tableId, action: { type: "drawDeck" } });
check("aynı oyuncunun sırasındaki ara adımda bildirim yok", !(await logs()).some((x) => x.kind === "turn"));
const hand = (await getDoc(doc(B.db, "tables", res.tableId, "hands", B.uid))).data();
await B.call("act", { tableId: res.tableId, action: { type: "discard", tileId: hand.rack[hand.rack.length - 1].id } });
t = await tbl();
const turn = await waitFor((l) => l.find((x) => x.kind === "turn"), 5000);
check("hamleden sonra rakibe \"sıra sende\" bildirimi", t.turnUid === A.uid && turn && turn.uid === A.uid && turn.tableId === res.tableId && /Berk/.test(turn.body) && /36/.test(turn.body), JSON.stringify(turn));

// 36 saat doldu: A hamle yapmadı, B talep eder; ikisine de sonuç bildirimi
await fetch(`${BASE}/tables/${res.tableId}?updateMask.fieldPaths=deadline`, { method: "PATCH", headers: owner, body: JSON.stringify({ fields: { deadline: { integerValue: String(Date.now() - 60_000) } } }) });
await B.call("claimTimeout", { tableId: res.tableId });
const lost = await waitFor((l) => l.find((x) => x.uid === A.uid && x.kind === "result"));
const won = await waitFor((l) => l.find((x) => x.uid === B.uid && x.kind === "result"));
check("hamle yapmayana: süre doldu, kaybettin", lost && /36/.test(lost.body) && /kaybettin/.test(lost.body), JSON.stringify(lost));
check("rakibine (İngilizce): kazandın +50", won && /won/.test(won.body) && /\+50/.test(won.body), JSON.stringify(won));
check("cihazı olmayana bildirim yazılmaz", !(await logs()).some((x) => x.uid === C.uid));

console.log(ok ? "\nHEPSİ GEÇTİ" : "\nHATA VAR");
process.exit(ok ? 0 : 1);
