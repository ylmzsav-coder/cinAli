// Emülatöre karşı liderlik tabloları: en çok çip kazananlar ve başarı oranı en yüksekler
// (oran listesi için en az 100 oyun şartı, engelli hesaplar listelenmez):
// node tests/emulator/leaders.mjs
import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInAnonymously } from "firebase/auth";
import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";
let ok = true;
const check = (l, c, x = "") => { console.log(`${c ? "✓" : "✗"} ${l}${x ? " — " + x : ""}`); if (!c) ok = false; };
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
// Diğer testlerin oyuncularından ayrışsın diye çok büyük değerler
const P = {
  ayla: await client("Ayla"),   // 120 oyun, 110 galibiyet (%92), 9.000.000 çip
  baris: await client("Barış"), // 300 oyun, 270 galibiyet (%90), 8.000.000 çip
  cem: await client("Cem"),     // 99 oyun, 99 galibiyet (%100) → oran listesine giremez, 7.000.000 çip
  dila: await client("Dila"),   // 1 oyun, 1 galibiyet (%100) → giremez
  emre: await client("Emre"),   // 500 oyun, 499 galibiyet ama engelli → hiçbir listede yok
  fatma: await client("Fatma"), // 100 oyun, 100 galibiyet (%100, tam sınırda) → giriyor, 1 çip
  gul: await client("Gül"),     // 200 oyun, 200 galibiyet ama 150'si Pişti (en çok oynadığı Pişti) → oran listesine giremez
  hakan: await client("Hakan"), // 200 oyun, 200 galibiyet, 60'ı Pişti (en çok oynadığı Word Okey) → giriyor
};
await P.ayla.call("testSetStats", { played: 120, won: 110, chipsWon: 9_000_000 });
await P.baris.call("testSetStats", { played: 300, won: 270, chipsWon: 8_000_000 });
await P.cem.call("testSetStats", { played: 99, won: 99, chipsWon: 7_000_000 });
await P.dila.call("testSetStats", { played: 1, won: 1, chipsWon: 0 });
await P.emre.call("testSetStats", { played: 500, won: 499, chipsWon: 99_000_000, banned: true });
await P.fatma.call("testSetStats", { played: 100, won: 100, chipsWon: 1 });
await P.gul.call("testSetStats", { played: 200, won: 200, chipsWon: 5, byGame: { pisti: 150 } });
await P.hakan.call("testSetStats", { played: 200, won: 200, chipsWon: 4, byGame: { pisti: 60, uzay: 10 } });
// Sınır denetimi: 20 oyuncu daha (%67, 1.000-20.000 çip) → listeler 19'da kesilmeli
for (let i = 1; i <= 20; i++) {
  const x = await client(`Oyuncu${i}`);
  await x.call("testSetStats", { played: 150, won: 100, chipsWon: i * 1000 });
}

const r = await P.dila.call("leaderboards", {});
const names = (l) => l.map((x) => x.name);
check("iki listede de tam 19 oyuncu (25 aday varken 19'da kesildi)", r.chips.length === 19 && r.rate.length === 19, `${r.chips.length} / ${r.rate.length}`);
check("listeye girme şartı 100 oyun", r.minGames === 100);
// Çip listesi: Ayla > Barış > Cem sırasıyla, engelli Emre yok
const ci = ["Ayla", "Barış", "Cem"].map((n) => names(r.chips).indexOf(n));
check("en çok çip: Ayla (9 milyon) > Barış (8 milyon) > Cem (7 milyon)", ci.every((i) => i >= 0) && ci[0] < ci[1] && ci[1] < ci[2], names(r.chips).join(", "));
check("engelli hesap (Emre, 99 milyon) çip listesinde yok", !names(r.chips).includes("Emre"));
check("hiç çip kazanmamış oyuncu (Dila) çip listesinde yok", !names(r.chips).includes("Dila"));
// Oran listesi
const rn = names(r.rate);
check("99 oyunda %100 (Cem) oran listesine giremez", !rn.includes("Cem"), rn.join(", "));
check("1 oyunda %100 (Dila) oran listesine giremez", !rn.includes("Dila"));
check("engelli hesap (Emre) oran listesinde yok", !rn.includes("Emre"));
check("en çok oynadığı oyun Pişti olan (Gül, 200 oyunda %100) oran listesine giremez", !rn.includes("Gül"), rn.join(", "));
check("Pişti de oynayan ama en çok Word Okey oynayan (Hakan, %100) oran listesinde", rn.includes("Hakan"));
const fi = rn.indexOf("Fatma"), ai = rn.indexOf("Ayla"), bi = rn.indexOf("Barış");
check("tam 100 oyunda %100 (Fatma) listeye girer ve Ayla'nın (%92) önünde", fi >= 0 && ai >= 0 && fi < ai, rn.join(", "));
check("Ayla (%92) Barış'ın (%90) önünde", ai >= 0 && bi >= 0 && ai < bi);
const f = r.rate[fi];
check("oran listesinde oran ve oyun sayısı gelir", f && f.rate === 100 && f.played === 100, JSON.stringify(f));
check("listedeki herkes en az 100 oyun tamamlamış", r.rate.every((x) => x.played >= 100), r.rate.map((x) => x.played).join(","));
check("çip listesi azalan sırada", r.chips.every((x, i) => i === 0 || r.chips[i - 1].chipsWon >= x.chipsWon));

console.log(ok ? "\nHEPSİ GEÇTİ" : "\nBAŞARISIZ");
process.exit(ok ? 0 : 1);
