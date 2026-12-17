// Emülatöre karşı Akış kısa videosu: Storage kuralları, feedPost doğrulaması, silme
// npx firebase emulators:exec --project demo-cinali --only auth,firestore,functions,storage "node tests/emulator/feedvideo.mjs"
import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInAnonymously } from "firebase/auth";
import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";
import { connectStorageEmulator, getMetadata, getStorage, ref, uploadBytes } from "firebase/storage";

async function client(name) {
  const app = initializeApp({ projectId: "demo-cinali", apiKey: "demo-key", storageBucket: "demo-cinali.appspot.com" }, name);
  const auth = getAuth(app); connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  const fns = getFunctions(app, "europe-west3"); connectFunctionsEmulator(fns, "127.0.0.1", 5001);
  const st = getStorage(app); connectStorageEmulator(st, "127.0.0.1", 9199);
  const { user } = await signInAnonymously(auth);
  const call = (n, d) => httpsCallable(fns, n)(d).then((r) => r.data);
  await call("bootstrap", { name });
  await call("heartbeat", { name, adult: true });
  const upload = (path, bytes, type = "video/mp4") => uploadBytes(ref(st, path), bytes, { contentType: type });
  const exists = (path) => getMetadata(ref(st, path)).then(() => true, (e) => (e.code === "storage/object-not-found" ? false : "?" + e.code));
  return { uid: user.uid, name, call, upload, exists };
}
const BASE = "http://127.0.0.1:8080/v1/projects/demo-cinali/databases/(default)/documents";
const owner = { Authorization: "Bearer owner", "Content-Type": "application/json" };
const resetRate = (uid) => fetch(`${BASE}/feedRate/${uid}`, { method: "DELETE", headers: owner });
const errCode = (p) => p.then(() => "BAŞARI", (e) => e.details?.code ?? e.code);
let ok = true;
const check = (label, cond, extra = "") => { console.log(`${cond ? "✓" : "✗"} ${label}${extra ? " — " + extra : ""}`); if (!cond) ok = false; };

const A = await client("Ayşe"), B = await client("Bora");
const bytes = new Uint8Array(4096).fill(7);
const poster = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP" + "A".repeat(200);

// Storage kuralları
check("kendi klasörüne video yüklenir", (await errCode(A.upload(`feedVideos/${A.uid}/abcd1234.mp4`, bytes))) === "BAŞARI");
check("başkasının klasörüne yüklenemez", (await errCode(B.upload(`feedVideos/${A.uid}/bora1234.mp4`, bytes))) === "storage/unauthorized");
check("video olmayan dosya yüklenemez", (await errCode(A.upload(`feedVideos/${A.uid}/resim1234.mp4`, bytes, "image/png"))) === "storage/unauthorized");
check("20 MB'tan büyük video yüklenemez", (await errCode(A.upload(`feedVideos/${A.uid}/buyuk1234.mp4`, new Uint8Array(20 * 1024 * 1024 + 1)))) === "storage/unauthorized");
check("başka klasöre yüklenemez", (await errCode(A.upload(`baska/${A.uid}.mp4`, bytes))) === "storage/unauthorized");
check("öteki oyuncu videoyu izleyebilir", (await B.exists(`feedVideos/${A.uid}/abcd1234.mp4`)) === true);

// feedPost doğrulaması
const v = (o = {}) => ({ path: `feedVideos/${A.uid}/abcd1234.mp4`, poster, duration: 12.34, ...o });
check("yüklenmemiş dosya reddedilir", (await errCode(A.call("feedPost", { kind: "moment", text: "", video: v({ path: `feedVideos/${A.uid}/yokyok12.mp4` }) }))) === "badVideo");
await B.upload(`feedVideos/${B.uid}/bora5678.mp4`, bytes);
check("başkasının videosu paylaşılamaz", (await errCode(A.call("feedPost", { kind: "moment", text: "", video: v({ path: `feedVideos/${B.uid}/bora5678.mp4` }) }))) === "badVideo");
check("30 sn'den uzun video reddedilir", (await errCode(A.call("feedPost", { kind: "moment", text: "", video: v({ duration: 45 }) }))) === "badVideo");
check("geçersiz kapak reddedilir", (await errCode(A.call("feedPost", { kind: "moment", text: "", video: v({ poster: "data:text/html;base64,PGI+" }) }))) === "badVideo");
check("resim ve video birlikte olmaz", (await errCode(A.call("feedPost", { kind: "moment", text: "", image: poster, video: v() }))) === "badRequest");
const p = await A.call("feedPost", { kind: "moment", text: "", video: v() });
check("yazısız videolu paylaşım yayımlanır", !!p?.id);
const got = (await B.call("feedList", {})).list.find((x) => x.id === p.id);
check("akışta video bilgisi gelir", got?.video?.path === v().path && got.video.poster === poster && got.video.duration === 12.3, JSON.stringify(got?.video ?? null).slice(0, 120));

// Silme
await A.call("feedDelete", { id: p.id });
check("paylaşım silinince video da silinir", (await A.exists(`feedVideos/${A.uid}/abcd1234.mp4`)) === false);
await resetRate(A.uid);
await A.upload(`feedVideos/${A.uid}/kalan123.webm`, bytes, "video/webm");
await A.call("deleteAccount", {});
check("hesap silinince bütün videoları silinir", (await B.exists(`feedVideos/${A.uid}/kalan123.webm`)) === false);

console.log(ok ? "HEPSİ GEÇTİ" : "HATA VAR");
process.exit(ok ? 0 : 1);
