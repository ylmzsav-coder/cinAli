// Emülatöre karşı bekleyen oyun (arkadaşla, hamle 36 saat): canlı masayı bozmaz, davet 3 gün,
// Aktif oyunlarım listesi, sıra sende sayısı, ilk hamleyi daveti kabul eden yapar,
// 36 saatte hamle yapılmazsa oyun biter (hamle yapmayan kaybeder, rakibi ödülü alır), en çok 10 oyun.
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
check("ilk hamleyi daveti kabul eden (B) yapar", t.turnUid === B.uid, t.turnUid === A.uid ? "sıra davet edende" : String(t.turnUid));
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

// 36 saat geçti (deadline geçmişe çekilir): bekleyen oyuncu süreyi talep eder, oyun hemen biter
await fetch(`${BASE}/tables/${res.tableId}?updateMask.fieldPaths=deadline`, { method: "PATCH", headers: owner, body: JSON.stringify({ fields: { deadline: { integerValue: String(Date.now() - 60_000) } } }) });
const w0 = Number((await raw(`wallets/${turn.uid}`)).balance?.integerValue ?? 0);
const r = await turn.call("claimTimeout", { tableId: res.tableId });
t = await tbl(turn);
check("süre dolunca oyun biter (bilgisayar geçmez)", r.forfeit === true && t.status === "finished" && t.seats.every((x) => !x.bot) && t.uids.includes(other.uid), JSON.stringify({ r, status: t.status }));
check("hamle yapmayan kaybeder, rakibi ödülü alır (giriş × 2 = 50)", t.payouts?.[turn.uid] === 50 && t.payouts?.[other.uid] === 0 && Number((await raw(`wallets/${turn.uid}`)).balance?.integerValue ?? 0) === w0 + 50, JSON.stringify(t.payouts));
check("başarı oranı: geç kalanda oynanan +1 (galibiyet yok), kazananda galibiyet +1", Number((await raw(`users/${other.uid}`)).gamesPlayed?.integerValue ?? 0) === 1 && Number((await raw(`users/${other.uid}`)).gamesWon?.integerValue ?? 0) === 0 && Number((await raw(`users/${turn.uid}`)).gamesWon?.integerValue ?? 0) === 1);
{
  const d = (await other.call("asyncGames", {}));
  check("Bitenler: geç kalanda kaybetti (süre doldu), aktiflerden düşer", d.list.length === 0 && d.done.length === 1 && d.done[0].result === "lost" && d.done[0].reason === "timeout" && d.done[0].opponent === turn.name && d.done[0].oppUid === turn.uid, JSON.stringify(d.done));
  const e = (await turn.call("asyncGames", {}));
  check("Bitenler: kazananda kazandı (rakibin süresi doldu), aktiflerden düşer", e.list.length === 0 && e.done.length === 1 && e.done[0].result === "won" && e.done[0].reason === "oppTimeout" && e.done[0].oppUid === other.uid, JSON.stringify(e.done));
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
