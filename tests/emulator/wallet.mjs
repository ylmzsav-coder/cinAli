// Emülatöre karşı kumbara testi: node tests/emulator/wallet.mjs
import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInAnonymously } from "firebase/auth";
import { connectFirestoreEmulator, doc, getDoc, getFirestore, setDoc } from "firebase/firestore";
import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";

const app = initializeApp({ projectId: "demo-cinali", apiKey: "demo-key", authDomain: "demo-cinali.firebaseapp.com" });
const auth = getAuth(app);
connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
const db = getFirestore(app);
connectFirestoreEmulator(db, "127.0.0.1", 8080);
const fns = getFunctions(app, "europe-west3");
connectFunctionsEmulator(fns, "127.0.0.1", 5001);
const call = (n, d) => httpsCallable(fns, n)(d).then((r) => r.data);
const err = (p) => p.then(() => "BEKLENMEDİK BAŞARI", (e) => `${e.code} ${e.details?.code}`);

const { user } = await signInAnonymously(auth);
console.log("giriş:", user.uid.slice(0, 6), "anonim:", user.isAnonymous);
console.log("bootstrap:", await call("bootstrap", { name: "Test" }));
console.log("bootstrap tekrar (çift hoş geldin yok):", await call("bootstrap", {}));
console.log("günlük:", await call("claimDaily"));
console.log("günlük tekrar:", await err(call("claimDaily")));
// İzle Kazan: her reklam +50, günde 5 hak; 6. reklam reddedilir (bakiye değişmez)
const check = (name, ok, extra = "") => console.log(`${ok ? "✓" : "✗"} ${name}${extra ? " — " + extra : ""}`);
{
  const before = (await getDoc(doc(db, "wallets", user.uid))).data().balance;
  for (let i = 0; i < 5; i++) await call("rewardAd");
  const after5 = (await getDoc(doc(db, "wallets", user.uid))).data();
  check("İzle Kazan: 5 reklam = +250 çip, günlük hak 5 kullanıldı", after5.balance - before === 250 && after5.adsToday === 5, `${before} → ${after5.balance}`);
  const sixth = await err(call("rewardAd"));
  check("İzle Kazan: 6. reklam reddedilir (adLimit), bakiye değişmez", /adLimit/.test(sixth) && (await getDoc(doc(db, "wallets", user.uid))).data().balance === after5.balance, sixth);
}
// Mağaza: test satın alması paketin çipini ekler; listede olmayan paket reddedilir
{
  const b0 = (await getDoc(doc(db, "wallets", user.uid))).data().balance;
  await call("testPurchase", { chips: 5000, productId: "wordokey_cip_5k" });
  const b1 = (await getDoc(doc(db, "wallets", user.uid))).data().balance;
  check("Mağaza: 5.000 çiplik paket alınınca kumbaraya 5.000 eklenir", b1 - b0 === 5000, `${b0} → ${b1}`);
  const bad = await err(call("testPurchase", { chips: 999999 }));
  check("Mağaza: listede olmayan paket reddedilir, bakiye değişmez", /invalid-argument/.test(bad) && (await getDoc(doc(db, "wallets", user.uid))).data().balance === b1, bad);
}
const w = (await getDoc(doc(db, "wallets", user.uid))).data();
console.log("kumbara okuma (kendi):", w.balance);
console.log("kumbaraya yazma (yasak olmalı):", await setDoc(doc(db, "wallets", user.uid), { balance: 1e9 }).then(() => "YAZILDI!", (e) => e.code));
console.log("başkasının kumbarası (yasak olmalı):", await getDoc(doc(db, "wallets", "baskasi")).then(() => "OKUNDU!", (e) => e.code));
process.exit(0);
