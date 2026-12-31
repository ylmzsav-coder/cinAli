import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInAnonymously } from "firebase/auth";
import { connectFirestoreEmulator, doc, getDoc, getFirestore } from "firebase/firestore";
import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";
// Emülatöre karşı Batak çevrimiçi masa testi (4 kişi): node tests/emulator/batak.mjs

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
  await call("heartbeat", { name, adult: true });
  const data = async (...path) => (await getDoc(doc(db, ...path))).data();
  return { uid: user.uid, db, call, name, data, balance: async () => (await data("wallets", user.uid)).balance };
}
const errCode = (p) => p.then(() => "BAŞARI", (e) => e.details?.code ?? e.code);
let ok = true;
const check = (label, cond, extra = "") => { console.log(`${cond ? "✓" : "✗"} ${label}${extra ? " — " + extra : ""}`); if (!cond) ok = false; };
const power = (c) => (c.r === 1 ? 14 : c.r);

{
  const P = [];
  for (const n of ["batakA", "batakB", "batakC", "batakD"]) P.push(await client(n));
  const [A, B, C, D] = P;
  const by = Object.fromEntries(P.map((p) => [p.uid, p]));
  const read = async (id) => { const t = await A.data("tables", id); return { t, view: t.view ? JSON.parse(t.view) : null }; };
  const a0 = await A.balance();
  let id;
  for (const p of P) id = (await p.call("joinTable", { type: "batak100", lang: "tr", name: p.name })).tableId;
  let { t, view } = await read(id);
  check("batak: 4 oyuncu aynı masada, giriş 100, masa dolunca başladı, bot yok", t.status === "playing" && t.uids.length === 4 && t.seats.every((s) => !s.bot) && (await A.balance()) === a0 - 100, t.status);
  check("batak: görünümde eller ve tohum yok, herkeste 13 kâğıt", !/"hand"|"seed"/.test(t.view) && view.players.every((p) => p.handCount === 13));
  check("batak: başkasının eli okunamaz", (await errCode(getDoc(doc(A.db, "tables", id, "hands", B.uid)))) === "permission-denied");
  const hands = await Promise.all(P.map((p) => p.data("tables", id, "hands", p.uid)));
  check("batak: herkes kendi 13 kâğıdını okur, 52 kâğıt farklı", new Set(hands.flatMap((h) => h.rack.map((c) => c.id))).size === 52);
  const turn = async () => { ({ t, view } = await read(id)); return by[t.seats[view.current].uid]; };
  let me = await turn();
  const other = P.find((p) => p !== me);
  check("batak: sırası olmayan ihale söyleyemez", (await errCode(other.call("act", { tableId: id, action: { type: "bid", n: 5 } }))) === "notYourTurn");
  check("batak: 4'ten küçük ihale olmaz", (await errCode(me.call("act", { tableId: id, action: { type: "bid", n: 3 } }))) === "ct_badBid");
  await me.call("act", { tableId: id, action: { type: "bid", n: 5 } });
  for (let k = 0; k < 3; k++) await (await turn()).call("act", { tableId: id, action: { type: "bid", n: 0 } });
  const bidder = await turn();
  check("batak: ihaleyi alan kozu seçer", view.phase === "trump" && bidder === me && view.bid === 5, view.phase);
  await bidder.call("act", { tableId: id, action: { type: "trump", suit: "S" } });
  me = await turn();
  check("batak: koz seçildi, ilk kâğıdı ihaleyi alan atar", view.phase === "play" && view.trump === "S" && me === bidder);
  const h = (await me.data("tables", id, "hands", me.uid)).rack;
  const trump = h.find((c) => c.s === "S");
  if (trump && h.some((c) => c.s !== "S")) check("batak: koz açılmadan kozla başlanamaz", (await errCode(me.call("act", { tableId: id, action: { type: "play", cardId: trump.id } }))) === "ct_batakRule");
  check("batak: elinde olmayan kâğıt atılamaz", (await errCode(me.call("act", { tableId: id, action: { type: "play", cardId: 999 } }))) === "ct_noTile");
  // İlk el: herkes sırayla kurala uyan ilk kâğıdı atar (kuralı sunucu denetler)
  for (let k = 0; k < 4; k++) {
    me = await turn();
    const cards = (await me.data("tables", id, "hands", me.uid)).rack.sort((x, y) => power(y) - power(x));
    for (const c of cards) if ((await errCode(me.call("act", { tableId: id, action: { type: "play", cardId: c.id } }))) === "BAŞARI") break;
  }
  await turn();
  check("batak: 4 kâğıt atılınca eli biri aldı, sıra onda; kayıt 4 kâğıt", view.log.length === 4 && view.trick.length === 0 && view.players[view.lastWinner].tricks === 1 && view.current === view.lastWinner);
  check("batak: süre dolmadan başkası yerine oynatamaz", (await A.call("claimTimeout", { tableId: id })).ok === false);
  check("batak: yazılı sohbet açık", (await A.call("sendText", { tableId: id, text: "Merhaba", uiLang: "tr" })).ok === true);
  // Kalkan oyuncunun yerine bilgisayar geçer, oyun sürer
  await D.call("leaveTable", { tableId: id });
  await turn();
  check("batak: kalkan oyuncunun yerine bilgisayar oturdu, sıra insanda, oyun sürüyor", t.status === "playing" && t.seats.filter((s) => s.bot).length === 1 && !t.seats[view.current].bot);
  // Birinci el bitene kadar süre dolumlarıyla ilerlet
  await A.call("testRunTimeouts", { tableId: id, turns: 52 - view.log.length });
  await turn();
  check("batak: 13 el oynandı, el sonu dökümü; 12 sn sonra yeni el", view.phase === "handEnd" && view.results.length === 1 && view.results[0].tricks.reduce((x, y) => x + y, 0) === 13 && t.deadline > Date.now() && t.deadline < Date.now() + 13_000, view.phase);
  check("batak: birden çok gerçek oyuncu varken sonraki el beklemeden dağıtılmaz", (await A.call("nextHand", { tableId: id })).ok === false);
  await new Promise((r) => setTimeout(r, Math.max(0, t.deadline - Date.now()) + 1900));
  await A.call("claimTimeout", { tableId: id });
  await turn();
  check("batak: süre dolunca ikinci el dağıtıldı", view.round === 2 && view.log.length === 0 && view.players.every((p) => p.handCount === 13), `el ${view.round} ${view.phase}`);
  const before = await A.balance();
  await A.call("testRunTimeouts", { tableId: id, winnerUid: A.uid });
  await turn();
  const ua = await A.data("users", A.uid), ub = await B.data("users", B.uid), ud = await D.data("users", D.uid);
  check("batak: A kazandı, ödül 400", t.status === "finished" && t.payouts[A.uid] === 400 && t.payouts[B.uid] === 0 && (await A.balance()) === before + 400, JSON.stringify(t.payouts));
  check("batak: profile ve oyun türüne işlendi (kalkan oyuncu dahil)", ua.gamesWon === 1 && ua.chipsWon === 400 && [ua, ub, ud].every((u) => u.gamesPlayed === 1 && u.byGame?.batak === 1), JSON.stringify([ua.byGame, ub.byGame, ud.byGame]));

  // Arkadaşlarla: 4 kişilik özel oda; iki kişiyle kurucu başlatır, boş koltuklara bilgisayar oturur
  const c = await A.call("createPrivateTable", { type: "batakozel100", lang: "tr", name: A.name, async: true });
  await B.call("joinPrivateTable", { code: c.code, name: B.name });
  id = c.tableId;
  t = await A.data("tables", id);
  check("batak: özel oda iki kişiyle bekliyor (bekleyen oyun değil)", t.status === "waiting" && t.uids.length === 2 && !t.async, t.status);
  check("batak: özel odayı yalnızca kuran başlatır", (await errCode(B.call("startTable", { tableId: id }))) === "hostOnly");
  await A.call("startTable", { tableId: id });
  await turn();
  check("batak: iki oyuncu + iki bilgisayarla başladı, sıra insanda", t.status === "playing" && t.seats.length === 4 && t.seats.filter((s) => s.bot).length === 2 && !t.seats[view.current].bot);
  await A.call("testRunTimeouts", { tableId: id });
  await turn();
  const sum = Object.values(t.payouts).reduce((x, y) => x + y, 0);
  check("batak: 4 el sonuna kadar oynandı; ödeme kazanana 400, bilgisayar kazanırsa 0, berabere 100'er iade", t.status === "finished" && view.results.length === 4 && sum === (view.winner === null ? 200 : t.seats[view.winner].bot ? 0 : 400), JSON.stringify([view.winner, t.payouts]));
  const e = await A.call("createPrivateTable", { type: "batakozel100", lang: "tr", name: A.name });
  for (const p of [B, C, D]) await p.call("joinPrivateTable", { code: e.code, name: p.name });
  check("batak: özel oda 4 kişi olunca kendiliğinden başladı", (await A.data("tables", e.tableId)).status === "playing");
}
console.log(ok ? "\nHEPSİ GEÇTİ" : "\nHATA VAR");
process.exit(ok ? 0 : 1);
