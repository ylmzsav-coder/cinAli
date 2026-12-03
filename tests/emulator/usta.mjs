// Emülatör: Sosyete masası (giriş 100, birinciye 400)
import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInAnonymously } from "firebase/auth";
import { connectFirestoreEmulator, doc, getDoc, getFirestore } from "firebase/firestore";
import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";
const app = initializeApp({ projectId: "demo-cinali", apiKey: "demo-key" });
const auth = getAuth(app); connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
const db = getFirestore(app); connectFirestoreEmulator(db, "127.0.0.1", 8080);
const fns = getFunctions(app, "europe-west3"); connectFunctionsEmulator(fns, "127.0.0.1", 5001);
const { user } = await signInAnonymously(auth);
const call = (n, d) => httpsCallable(fns, n)(d).then((r) => r.data);
await call("bootstrap", { name: "Usta" });
const bal = async () => (await getDoc(doc(db, "wallets", user.uid))).data().balance;
const b0 = await bal();
await call("testSetStats", { played: 10, won: 9 }); // Sosyete şartı: başarı oranı en az %76
const j = await call("joinTable", { type: "usta", lang: "tr", name: "Usta" });
await call("startTable", { tableId: j.tableId });
const tb = (await getDoc(doc(db, "tables", j.tableId))).data();
const ok = tb.status === "playing" && tb.seats.length === 4 && (await bal()) === b0 - 100;
console.log(ok ? "✓ Sosyete masası: 100 giriş alındı, oyun başladı" : "✗ " + JSON.stringify({ b0, b: await bal(), st: tb.status }));
// Kaldırılan VIP Oda: eski masa türlerine oturulamaz
await call("leaveTable", { tableId: j.tableId }).catch(() => {});
const gone = [];
for (const type of ["vip2", "vip2m", "vip2u"]) gone.push(await call("joinTable", { type, lang: "tr", name: "Usta" }).then(() => "açıldı", (e) => e.details?.code ?? e.code));
const ok2 = gone.every((x) => x === "badRequest");
console.log(ok2 ? "✓ eski VIP masa türleri kapalı" : "✗ eski VIP masa türleri " + JSON.stringify(gone));
process.exit(ok && ok2 ? 0 : 1);
