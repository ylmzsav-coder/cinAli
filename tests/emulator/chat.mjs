// Sohbet testi: serbest yazışma yalnızca Sosyete'de (filtreli); VIP Oda'da yazı yok, sesli sohbet var. node tests/emulator/chat.mjs
import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInAnonymously } from "firebase/auth";
import { addDoc, collection, connectFirestoreEmulator, getDocs, getFirestore, serverTimestamp } from "firebase/firestore";
import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";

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
  await call("bootstrap", {});
  return { uid: user.uid, db, call };
}
const errCode = (p) => p.then(() => "izin verildi", (e) => e.details?.code ?? e.code);
let ok = true;
const check = (l, c, x = "") => { console.log(`${c ? "✓" : "✗"} ${l}${x ? " — " + x : ""}`); if (!c) ok = false; };

// Çaylak masası: sohbet yok
const A = await client("chatA"), B = await client("chatB"), C = await client("chatC"), D = await client("chatD"), E = await client("chatE");
const caylak = (await A.call("joinTable", { type: "caylak", lang: "en", name: "A" })).tableId;
const addTo = (c, id, data) => addDoc(collection(c.db, "tables", id, "chat"), data).then(() => "izin verildi", (e) => e.code);
check("Çaylak masada hazır mesaj gönderilir", (await addTo(A, caylak, { uid: A.uid, kind: "msg", id: "hello", at: serverTimestamp() })) === "izin verildi");
check("Çaylak masada emoji gönderilir", (await addTo(A, caylak, { uid: A.uid, kind: "emoji", id: "👍", at: serverTimestamp() })) === "izin verildi");
check("Çaylak masada serbest metin yazılamaz (kural)", (await addTo(A, caylak, { uid: A.uid, kind: "text", id: "", text: "selam", at: serverTimestamp() })) === "permission-denied");
check("Çaylak masada yazışma yok", (await errCode(A.call("sendText", { tableId: caylak, text: "selam", uiLang: "tr" }))) === "chatVipOnly");
await A.call("leaveTable", { tableId: caylak });

// VIP oda: hazır mesaj ve emoji var, serbest yazı yok (sesli sohbet var)
await A.call("testSubscribeVip"); await B.call("testSubscribeVip");
const vip = (await A.call("joinTable", { type: "vip2", lang: "tr", name: "A", gender: "erkek", want: "kadin" })).tableId;
await B.call("joinTable", { type: "vip2", lang: "tr", name: "B", gender: "kadin", want: "erkek" });
check("VIP odada hazır mesaj", (await addTo(A, vip, { uid: A.uid, kind: "msg", id: "hello", at: serverTimestamp() })) === "izin verildi");
check("VIP odada emoji", (await addTo(B, vip, { uid: B.uid, kind: "emoji", id: "🔥", at: serverTimestamp() })) === "izin verildi");
check("VIP odada serbest yazı gönderilemez", (await errCode(A.call("sendText", { tableId: vip, text: "selam", uiLang: "tr" }))) === "chatVipOnly");
// Sosyete: serbest yazışma; küfür ve hakaret filtresi
await D.call("testSetStats", { played: 10, won: 9 });
const sos = (await D.call("joinTable", { type: "usta", lang: "tr", name: "D" })).tableId;
await E.call("testSetStats", { played: 10, won: 9 }); await E.call("joinTable", { type: "usta", lang: "tr", name: "E" });
const r1 = await D.call("sendText", { tableId: sos, text: "lan bu ne biçim hamle, salak", uiLang: "tr" });
check("Sosyete'de hakaret gönderilmez", r1.ok === false && r1.blocked === true, JSON.stringify(r1));
await new Promise((r) => setTimeout(r, 2100));
await new Promise((r) => setTimeout(r, 1600));
const r2 = await D.call("sendText", { tableId: sos, text: "iyi oyunlar", uiLang: "tr" });
check("Sosyete'de ikinci mesaj", r2.ok === true);
await new Promise((r) => setTimeout(r, 1600));
check("Sosyete'de bağlantı engellenir (iletişim)", (await errCode(D.call("sendText", { tableId: sos, text: "bak: https://ornek.com", uiLang: "tr" }))) === "illegalContent");
const texts = (await getDocs(collection(E.db, "tables", sos, "chat"))).docs.map((d) => d.data()).filter((x) => x.kind === "text").map((x) => x.text);
check("rakip mesajları okuyabilir (hakaretli mesaj masaya gitmedi)", texts.length === 1 && texts[0] === "iyi oyunlar", texts.join(" | "));
check("başkası adına yazılamaz", (await addTo(A, vip, { uid: B.uid, kind: "msg", id: "hello", at: serverTimestamp() })) === "permission-denied");
check("masada olmayan yazamaz", (await addTo(C, vip, { uid: C.uid, kind: "msg", id: "hello", at: serverTimestamp() })) === "permission-denied");
check("masada olmayan okuyamaz", (await getDocs(collection(C.db, "tables", vip, "chat")).then(() => "izin verildi", (e) => e.code)) === "permission-denied");
console.log(ok ? "\nHEPSİ GEÇTİ" : "\nHATA VAR");
process.exit(ok ? 0 : 1);
