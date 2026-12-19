import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInAnonymously } from "firebase/auth";
import { connectFirestoreEmulator, doc, getDoc, getDocs, collection, getFirestore } from "firebase/firestore";
import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";
// Emülatöre karşı Pişti çevrimiçi masa testi: node tests/emulator/pisti.mjs

async function client(name) {
  const app = initializeApp({ projectId: "demo-cinali", apiKey: "demo-key" }, name);
  const auth = getAuth(app);
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  const db = getFirestore(app);
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
  const fns = getFunctions(app, "europe-west3");
  connectFunctionsEmulator(fns, "127.0.0.1", 5001);
  const { user } = await signInAnonymously(auth);
  const call = (n, d) => httpsCallable(fns, n)(d).then((r) => r.data);
  await call("bootstrap", { name });
  await call("heartbeat", { name });
  const balance = async () => (await getDoc(doc(db, "wallets", user.uid))).data().balance;
  const stats = async () => { const u = (await getDoc(doc(db, "users", user.uid))).data(); return [u.gamesPlayed ?? 0, u.gamesWon ?? 0]; };
  return { uid: user.uid, db, call, name, balance, stats };
}
const errCode = (p) => p.then(() => "BAŞARI", (e) => e.details?.code ?? e.code);
let ok = true;
const check = (label, cond, extra = "") => { console.log(`${cond ? "✓" : "✗"} ${label}${extra ? " — " + extra : ""}`); if (!cond) ok = false; };

{
  const A = await client("pistiA"), B = await client("pistiB");
  const a0 = await A.balance();
  const ja = await A.call("joinTable", { type: "pisti25", lang: "tr", name: A.name });
  const jb = await B.call("joinTable", { type: "pisti25", lang: "tr", name: B.name });
  check("pişti: iki oyuncu aynı 2 kişilik masada, giriş 25", ja.tableId === jb.tableId && (await A.balance()) === a0 - 25, `${a0} → ${await A.balance()}`);
  const id = ja.tableId;
  const read = async (c) => {
    const t = (await getDoc(doc(c.db, "tables", id))).data();
    const h = (await getDoc(doc(c.db, "tables", id, "hands", c.uid))).data();
    return { t, view: t.view ? JSON.parse(t.view) : null, hand: h };
  };
  let { t, view, hand } = await read(A);
  check("pişti: masa başladı, 2 koltuk, bot yok", t.status === "playing" && t.seats.length === 2 && t.seats.every((s) => !s.bot), t.status);
  check("pişti: ortada 1 açık + 3 kapalı, herkese 4 kâğıt, destede 40", view.pile.length === 1 && view.closed === 3 && view.deckCount === 40 && view.players.every((p) => p.handCount === 4), JSON.stringify({ pile: view.pile.length, closed: view.closed, deck: view.deckCount }));
  check("pişti: görünümde deste, eller, kapalı kâğıtlar ve tohum yok", !("deck" in view) && !("seed" in view) && view.players.every((p) => !("hand" in p) && !("taken" in p)));
  check("pişti: başkasının eli okunamaz", (await getDoc(doc(A.db, "tables", id, "hands", B.uid)).then(() => "EVET", (e) => e.code)) === "permission-denied");
  check("pişti: kendi eli okunur (4 kâğıt)", Array.isArray(hand.rack) && hand.rack.length === 4);
  const by = { [A.uid]: A, [B.uid]: B };
  for (let k = 0; k < 10; k++) {
    ({ t, view } = await read(A));
    if (t.status !== "playing") break;
    const me = by[t.seats[view.current].uid], other = me === A ? B : A;
    const h = (await getDoc(doc(me.db, "tables", id, "hands", me.uid))).data();
    if (k === 0) {
      check("pişti: sırası olmayan oynayamaz", (await errCode(other.call("act", { tableId: id, action: { type: "play", cardId: h.rack[0].id } }))) === "notYourTurn");
      check("pişti: elinde olmayan kâğıt atılamaz", (await errCode(me.call("act", { tableId: id, action: { type: "play", cardId: 999 } }))) === "ct_noTile");
    }
    await me.call("act", { tableId: id, action: { type: "play", cardId: h.rack[0].id } });
  }
  ({ t, view } = await read(A));
  check("pişti: 10 hamle oynandı, eller yeniden dağıtıldı (deste 32)", view.turns === 10 && view.deckCount === 32 && view.round === 2, `tur ${view.turns}, deste ${view.deckCount}`);
  const [pa, wa] = await A.stats(), [pb] = await B.stats();
  const before = await A.balance();
  await A.call("testRunTimeouts", { tableId: id, winnerUid: A.uid });
  ({ t, view } = await read(A));
  check("pişti: A kazandı, ödül 50", t.status === "finished" && t.payouts[A.uid] === 50 && t.payouts[B.uid] === 0 && (await A.balance()) === before + 50, JSON.stringify(t.payouts));
  const [pa2, wa2] = await A.stats(), [pb2] = await B.stats();
  const ud = async (P) => (await getDoc(doc(P.db, "users", P.uid))).data();
  const ua = await ud(A);
  check("pişti: oyun profile ve başarı oranına işlenir (oynanan/kazanılan, kazanılan çip, oyun türü sayısı)", pa2 === pa + 1 && wa2 === wa + 1 && pb2 === pb + 1 && ua.chipsWon === 50 && ua.byGame?.pisti === 1, `${pa}→${pa2} ${wa}→${wa2} çip ${ua.chipsWon} ${JSON.stringify(ua.byGame)}`);

  // Arkadaşla: özel oda, süre dolumlarıyla sonuna kadar (bütün deste oynanır)
  const c = await A.call("createPrivateTable", { type: "pistiozel25", lang: "tr", name: A.name });
  const j = await B.call("joinPrivateTable", { code: c.code, name: B.name });
  check("pişti: özel oda kodla açıldı, dolunca başladı", !!c.code && j.tableId === c.tableId && (await getDoc(doc(A.db, "tables", c.tableId))).data().status === "playing");
  const r = await A.call("testRunTimeouts", { tableId: c.tableId });
  const ct = (await getDoc(doc(A.db, "tables", c.tableId))).data();
  const cv = JSON.parse(ct.view);
  const sum = Object.values(ct.payouts).reduce((a, b) => a + b, 0);
  check("pişti: süre dolumlarıyla deste biter (48 hamle, 52 kâğıt dağıldı); kazanan 50 alır ya da girişler iade", ct.status === "finished" && cv.turns === 48 && cv.players.reduce((a, p) => a + p.cards, 0) === 52 && sum === 50, `${r.reason} ${JSON.stringify(ct.payouts)}`);
  // Masadan kalkma: yeri bota geçer
  const e = await A.call("createPrivateTable", { type: "pistiozel25", lang: "tr", name: A.name });
  await B.call("joinPrivateTable", { code: e.code, name: B.name });
  await B.call("leaveTable", { tableId: e.tableId });
  const et = (await getDoc(doc(A.db, "tables", e.tableId))).data();
  check("pişti: kalkan oyuncunun yeri bota geçer", (et.status === "playing" || et.status === "finished") && et.seats.some((s) => s.bot), et.status);
  await A.call("leaveTable", { tableId: e.tableId });
}
console.log(ok ? "\nHEPSİ GEÇTİ" : "\nHATA VAR");
process.exit(ok ? 0 : 1);
