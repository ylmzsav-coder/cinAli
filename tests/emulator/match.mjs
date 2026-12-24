import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInAnonymously } from "firebase/auth";
import { connectFirestoreEmulator, doc, getDoc, getDocs, collection, getFirestore } from "firebase/firestore";
import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";
// Emülatöre karşı Uzay ve Çiftetelli çevrimiçi masa testi: node tests/emulator/match.mjs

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

for (const game of ["uzay", "cifte"]) {
  const A = await client(`${game}A`), B = await client(`${game}B`);
  const type = `${game}100`;
  const a0 = await A.balance();
  const ja = await A.call("joinTable", { type, lang: "tr", name: A.name });
  const jb = await B.call("joinTable", { type, lang: "tr", name: B.name });
  // Uzay ve Çiftetelli 2 kişilik (dolunca kendiliğinden başlar, bilgisayar yok)
  const seats = 2, prize = 200;
  check(`${game}: iki oyuncu aynı ${seats} kişilik masada, giriş 100`, ja.tableId === jb.tableId && (await A.balance()) === a0 - 100, `${a0} → ${await A.balance()}`);
  const id = ja.tableId;
  if (seats === 4) await A.call("startTable", { tableId: id });
  const read = async (c) => {
    const t = (await getDoc(doc(c.db, "tables", id))).data();
    const h = (await getDoc(doc(c.db, "tables", id, "hands", c.uid))).data();
    return { t, view: t.view ? JSON.parse(t.view) : null, hand: h };
  };
  let { t, view, hand } = await read(A);
  check(`${game}: masa başladı, ${seats} koltuk (${seats - 2} bot)`, t.status === "playing" && t.seats.length === seats && t.seats.filter((s) => s.bot).length === seats - 2);
  if (game === "uzay") check("uzay: herkese 14 taş, destede 74 − 28 − 1 (ilk başlayan çekti) ya da 46", [45, 46].includes(view.deckCount) && view.players.every((p) => p.rackCount === 14 || p.rackCount === 15), `deste ${view.deckCount}`);
  if (game === "cifte") check("cifte: herkese 10 taş, destede 76 − 20 − 1 (ilk başlayan çekti) ya da 56", [55, 56].includes(view.deckCount) && view.players.every((p) => p.rackCount === 10 || p.rackCount === 11), `deste ${view.deckCount}`);
  check(`${game}: görünümde deste, ıstaka ve tohum yok`, !("deck" in view) && !("seed" in view) && view.players.every((p) => !("rack" in p) && p.rackCount > 0) && view.deckCount > 0, `deste ${view.deckCount}`);
  check(`${game}: başkasının ıstakası okunamaz`, (await getDoc(doc(A.db, "tables", id, "hands", B.uid)).then(() => "EVET", (e) => e.code)) === "permission-denied");
  check(`${game}: kendi ıstakası okunur`, Array.isArray(hand.rack) && hand.rack.length > 0, `${hand.rack.length} taş`);
  // Birkaç insan hamlesi: sırası gelen çeker ve ilk taşını atar
  const by = { [A.uid]: A, [B.uid]: B };
  let moves = 0;
  for (let k = 0; k < 6; k++) {
    ({ t, view } = await read(A));
    if (t.status !== "playing") break;
    const me = by[t.seats[view.current].uid], other = me === A ? B : A;
    if (k === 0) {
      check(`${game}: sırası olmayan oynayamaz`, (await errCode(other.call("act", { tableId: id, action: { type: "draw" } }))) === "notYourTurn");
      check(`${game}: çekmeden atamaz`, (await errCode(me.call("act", { tableId: id, action: { type: "discard", tileId: 0 } }))) === "ct_drawFirst");
    }
    await me.call("act", { tableId: id, action: { type: "draw" } });
    const v2 = JSON.parse((await getDoc(doc(me.db, "tables", id))).data().view);
    // Çiftetelli: işe yarayan taş alınınca taş atmadan sıra geçer
    if (v2.phase === "discard" && t.seats[v2.current].uid === me.uid) {
      const h = (await getDoc(doc(me.db, "tables", id, "hands", me.uid))).data();
      await me.call("act", { tableId: id, action: { type: "discard", tileId: h.rack[0].id } });
    }
    moves++;
  }
  ({ t, view } = await read(A));
  check(`${game}: insanlar hamle yaptı, botlar sunucuda oynadı`, moves >= 4 && view.turns >= moves, `hamle ${moves}, tur ${view.turns}`);
  // A kazanmış gibi bitir: ödül (Uzay ve Çiftetelli 200), başarı sayıları
  const [pa, wa] = await A.stats(), [pb] = await B.stats();
  const before = await A.balance();
  await A.call("testRunTimeouts", { tableId: id, winnerUid: A.uid });
  ({ t, view } = await read(A));
  check(`${game}: oyun bitti, A kazandı, ödül ${prize}`, t.status === "finished" && t.payouts[A.uid] === prize && t.payouts[B.uid] === 0 && (await A.balance()) === before + prize, JSON.stringify(t.payouts));
  const [pa2, wa2] = await A.stats(), [pb2] = await B.stats();
  check(`${game}: başarı oranı işlendi`, pa2 === pa + 1 && wa2 === wa + 1 && pb2 === pb + 1);

  // Arkadaşla: 2 kişilik özel oda, davet kodu, ödül giriş × 2
  const c = await A.call("createPrivateTable", { type: `${game}ozel100`, lang: "tr", name: A.name });
  const j = await B.call("joinPrivateTable", { code: c.code, name: B.name });
  check(`${game}: özel oda kodla açıldı`, !!c.code && j.tableId === c.tableId);
  check(`${game}: 2 kişilik oda dolunca kendiliğinden başlar`, (await getDoc(doc(A.db, "tables", c.tableId))).data().status === "playing");
  const pt = (await getDoc(doc(A.db, "tables", c.tableId))).data();
  check(`${game}: özel oda 2 kişilik, bot yok`, pt.status === "playing" && pt.seats.length === 2 && pt.seats.every((s) => !s.bot));
  const bb = await B.balance();
  await B.call("testRunTimeouts", { tableId: c.tableId, winnerUid: B.uid });
  const pt2 = (await getDoc(doc(A.db, "tables", c.tableId))).data();
  check(`${game}: özel odada kazanan 200 alır`, pt2.payouts[B.uid] === 200 && (await B.balance()) === bb + 200, JSON.stringify(pt2.payouts));
  // Kimse bitiremedi: girişler iade
  const d = await A.call("createPrivateTable", { type: `${game}ozel100`, lang: "tr", name: A.name });
  await B.call("joinPrivateTable", { code: d.code, name: B.name });
  await A.call("startTable", { tableId: d.tableId });
  const r = await A.call("testRunTimeouts", { tableId: d.tableId });
  const dt = (await getDoc(doc(A.db, "tables", d.tableId))).data();
  check(`${game}: süre dolumlarıyla sonuna kadar: oyun biter`, dt.status === "finished", `${r.reason} ${JSON.stringify(dt.payouts)}`);
  // Masadan kalkma: yeri bota geçer, oyun sürer
  const e = await A.call("createPrivateTable", { type: `${game}ozel100`, lang: "tr", name: A.name });
  await B.call("joinPrivateTable", { code: e.code, name: B.name });
  await A.call("startTable", { tableId: e.tableId });
  await B.call("leaveTable", { tableId: e.tableId });
  const et = (await getDoc(doc(A.db, "tables", e.tableId))).data();
  check(`${game}: kalkan oyuncunun yeri bota geçer`, (et.status === "playing" || et.status === "finished") && et.seats.some((s) => s.bot), et.status);
  await A.call("leaveTable", { tableId: e.tableId });
}
// Word 101 kaldırıldı (kullanıcının kararı, 24.12.2026): yeni masa açılmaz
{
  const A = await client("w101X");
  check("Word 101: yeni masa açılmaz (oturma ve özel masa)", (await errCode(A.call("joinTable", { type: "w101_100", lang: "tr", name: A.name }))) === "badRequest" && (await errCode(A.call("createPrivateTable", { type: "w101_250", lang: "tr", name: A.name }))) === "badRequest");
}
console.log(ok ? "\nHEPSİ GEÇTİ" : "\nHATA VAR");
process.exit(ok ? 0 : 1);
