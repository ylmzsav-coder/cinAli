// Emülatöre karşı bekleyen oyun (arkadaşla, hamle 36 saat): canlı masayı bozmaz, davet 3 gün,
// Aktif oyunlarım listesi, sıra sende sayısı, süre dolunca yerine bilgisayar, en çok 10 oyun.
// npx firebase emulators:exec --project demo-cinali --only auth,firestore,functions "node tests/emulator/async.mjs"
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
const raw = async (path) => (await (await fetch(`${BASE}/${path}`, { headers: owner })).json()).fields ?? {};
const errCode = (p) => p.then(() => "BAŞARI", (e) => e.details?.code ?? e.code);
let ok = true;
const check = (label, cond, extra = "") => { console.log(`${cond ? "✓" : "✗"} ${label}${extra ? " — " + extra : ""}`); if (!cond) ok = false; };
const TYPE = "caylakozel25", lang = "tr";

const A = await client("Ayten"), B = await client("Berk");
await A.call("sendFriendRequest", { targetUid: B.uid });
// A canlı bir masada oturuyor
const live = await A.call("joinTable", { type: "caylak25", lang, name: "Ayten" });
const res = await A.call("createPrivateTable", { type: TYPE, lang, name: "Ayten", async: true });
check("canlı masadayken bekleyen oyun açılır (eski masaya dönmez)", res.tableId !== live.tableId && !res.resumed && res.code);
check("canlı masası (activeTable) değişmez", (await raw(`users/${A.uid}`)).activeTable?.stringValue === live.tableId);
await A.call("inviteFriend", { tableId: res.tableId, friendUid: B.uid });
const inv = (await B.call("friendsStatus", {})).invites;
check("B'ye bekleyen oyun daveti gider (async)", inv.length === 1 && inv[0].async === true && inv[0].code === res.code, JSON.stringify(inv));
let la = await A.call("asyncGames", {});
check("Aktif oyunlarım: davet bekleniyor, rakip adı davet edilen", la.list.length === 1 && la.list[0].status === "waiting" && la.list[0].opponent === "Berk" && la.max === 10, JSON.stringify(la));

await B.call("joinPrivateTable", { code: res.code, name: "Berk" });
const tbl = async (c = A) => (await getDoc(doc(c.db, "tables", res.tableId))).data();
let t = await tbl();
const now = Date.now();
check("B katılınca oyun kendiliğinden başlar", t.status === "playing" && t.async === true);
check("hamle süresi 36 saat", t.deadline > now + 35.9 * 3600_000 && t.deadline < now + 36.1 * 3600_000, String(t.deadline - now));
check("sıra bir insanda (turnUid)", t.turnUid === A.uid || t.turnUid === B.uid);
check("B'nin activeTable'ı yazılmaz", !(await raw(`users/${B.uid}`)).activeTable?.stringValue);
const turn = t.turnUid === A.uid ? A : B, other = turn === A ? B : A;
const lt = (await turn.call("asyncGames", {})).list[0], lo = (await other.call("asyncGames", {})).list[0];
check("Aktif oyunlarım: sıra sende / sıra onda", lt.myTurn === true && lo.myTurn === false && lt.opponent === other.name);
check("ana menü için sıra sende sayısı", (await turn.call("friendsStatus", {})).asyncTurns === 1 && (await other.call("friendsStatus", {})).asyncTurns === 0);

// Sırası olan bir hamle yapar: sıra öbürüne geçer, süre yeniden 36 saat
const view = JSON.parse(t.view);
if (view.phase === "draw") await turn.call("act", { tableId: res.tableId, action: { type: "drawDeck" } });
const hand = (await getDoc(doc(turn.db, "tables", res.tableId, "hands", turn.uid))).data();
await turn.call("act", { tableId: res.tableId, action: { type: "discard", tileId: hand.rack[hand.rack.length - 1].id } });
t = await tbl();
check("hamleden sonra sıra rakipte, süre 36 saat", t.turnUid === other.uid && t.deadline > Date.now() + 35.9 * 3600_000, `${t.turnUid === other.uid}`);
check("erken süre talebi işe yaramaz", (await turn.call("claimTimeout", { tableId: res.tableId })).ok === false);

// 36 saat geçti (deadline geçmişe çekilir): bekleyen oyuncu süreyi talep eder, geç kalanın yerine bilgisayar geçer
await fetch(`${BASE}/tables/${res.tableId}?updateMask.fieldPaths=deadline`, { method: "PATCH", headers: owner, body: JSON.stringify({ fields: { deadline: { integerValue: String(Date.now() - 60_000) } } }) });
const r = await turn.call("claimTimeout", { tableId: res.tableId });
t = await tbl(turn);
const lateSeat = t.seats.find((x) => x.name === other.name);
check("süre dolunca geç kalanın yerine bilgisayar", r.forfeit === true && lateSeat.bot === true && !lateSeat.uid && !t.uids.includes(other.uid), JSON.stringify(r));
check("geç kalanın listesinden oyun düşer, kalanınkinde rakip bilgisayar", (await other.call("asyncGames", {})).list.length === 0 && (await turn.call("asyncGames", {})).list[0]?.oppBot === true);
check("geç kalan kaybetmiş sayılır (oynanan oyun +1)", Number((await raw(`users/${other.uid}`)).gamesPlayed?.integerValue ?? 0) === 1);
{
  const d = (await other.call("asyncGames", {})).done ?? [];
  check("Bitenler: geç kalanda kaybetti (süre doldu), rakip adı ve hesabı", d.length === 1 && d[0].result === "lost" && d[0].reason === "timeout" && d[0].opponent === turn.name && d[0].oppUid === turn.uid, JSON.stringify(d));
  check("Bitenler: oyun sürerken kalanın listesi boş", ((await turn.call("asyncGames", {})).done ?? []).length === 0);
  // Kalan oyuncu bilgisayara karşı oyunu bitirir: Bitenler'e "rakip süresinde oynamadı" ile düşer
  await turn.call("testRunTimeouts", { tableId: res.tableId });
  const e = (await turn.call("asyncGames", {}));
  check("Bitenler: oyun bitince kalanın listesinde (rakibin süresi doldu), aktiflerden düşer", e.list.length === 0 && e.done.length === 1 && e.done[0].reason === "oppTimeout" && e.done[0].oppUid === other.uid && ["won", "lost", "draw"].includes(e.done[0].result), JSON.stringify(e.done));
}
check("A'nın canlı masası hâlâ yerinde", (await raw(`users/${A.uid}`)).activeTable?.stringValue === live.tableId);

// En çok 10 bekleyen oyun
const C = await client("Cemal");
for (let i = 0; i < 10; i++) await C.call("createPrivateTable", { type: TYPE, lang, name: "Cemal", async: true });
check("11. bekleyen oyun açılamaz", (await errCode(C.call("createPrivateTable", { type: TYPE, lang, name: "Cemal", async: true }))) === "asyncLimit");
check("canlı (bekleyen olmayan) özel masa yine açılabilir", (await errCode(C.call("createPrivateTable", { type: TYPE, lang, name: "Cemal" }))) === "BAŞARI");
const one = (await C.call("asyncGames", {})).list.find((x) => x.status === "waiting");
await C.call("leaveTable", { tableId: one.id });
check("bekleyen davetten vazgeçince yer açılır ve giriş iade edilir", (await C.call("asyncGames", {})).list.length === 9);

console.log(ok ? "\nHEPSİ GEÇTİ" : "\nHATA VAR");
process.exit(ok ? 0 : 1);
