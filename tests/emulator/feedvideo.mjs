// Emülatöre karşı Akış kısa videosu: yükleme izni (günde 1), Storage kuralları, feedPost doğrulaması,
// izleme adresi ve günlük izlenme tavanı, depolama tavanı (en eski video kaldırılır), silme
// npx firebase emulators:exec --project demo-cinali --only auth,firestore,functions,storage "node tests/emulator/feedvideo.mjs"
import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInAnonymously } from "firebase/auth";
import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";
import { connectStorageEmulator, getStorage, ref, uploadBytes } from "firebase/storage";

const BUCKET = "demo-cinali.appspot.com";
async function client(name) {
  const app = initializeApp({ projectId: "demo-cinali", apiKey: "demo-key", storageBucket: BUCKET }, name);
  const auth = getAuth(app); connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  const fns = getFunctions(app, "europe-west3"); connectFunctionsEmulator(fns, "127.0.0.1", 5001);
  const st = getStorage(app); connectStorageEmulator(st, "127.0.0.1", 9199);
  const { user } = await signInAnonymously(auth);
  const call = (n, d) => httpsCallable(fns, n)(d).then((r) => r.data);
  await call("bootstrap", { name });
  await call("heartbeat", { name, adult: true });
  const upload = (path, bytes, type = "video/mp4") => uploadBytes(ref(st, path), bytes, { contentType: type });
  return { uid: user.uid, name, call, upload };
}
const BASE = "http://127.0.0.1:8080/v1/projects/demo-cinali/databases/(default)/documents";
const owner = { Authorization: "Bearer owner", "Content-Type": "application/json" };
const del = (path) => fetch(`${BASE}/${path}`, { method: "DELETE", headers: owner });
const patch = (path, fields) => fetch(`${BASE}/${path}`, { method: "PATCH", headers: owner, body: JSON.stringify({ fields }) });
const getDoc = async (path) => (await fetch(`${BASE}/${path}`, { headers: owner })).json();
// Dosya sunucuda var mı (Storage emülatörü, yönetici erişimi)
const exists = async (path) => (await fetch(`http://127.0.0.1:9199/v0/b/${BUCKET}/o/${encodeURIComponent(path)}`, { headers: { Authorization: "Bearer owner" } })).status === 200;
const resetRate = async (uid) => { await del(`feedRate/${uid}`); };
const errCode = (p) => p.then(() => "BAŞARI", (e) => e.details?.code ?? e.code);
let ok = true;
const check = (label, cond, extra = "") => { console.log(`${cond ? "✓" : "✗"} ${label}${extra ? " — " + extra : ""}`); if (!cond) ok = false; };

const A = await client("Ayşe"), B = await client("Bora"), C = await client("Can");

// Video şimdilik yalnızca Sosyete seviyesi: başarı oranı %76+ ve en az 10 oyun
check("yeni oyuncu (0 oyun) video izni alamaz", (await errCode(C.call("feedVideoSlot", { type: "video/mp4" }))) === "videoSosyeteOnly");
await C.call("testSetStats", { played: 10, won: 7 });
check("%70 oyuncu (Fifty Cent) video izni alamaz", (await errCode(C.call("feedVideoSlot", { type: "video/mp4" }))) === "videoSosyeteOnly");
await C.call("testSetStats", { played: 1, won: 1 });
check("tek oyunla %100 olan oyuncu da alamaz (en az 10 oyun)", (await errCode(C.call("feedVideoSlot", { type: "video/mp4" }))) === "videoSosyeteOnly");
await A.call("testSetStats", { played: 10, won: 8 });
await B.call("testSetStats", { played: 20, won: 19 });
const bytes = new Uint8Array(4096).fill(7);
const poster = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP" + "A".repeat(200);

// Yükleme izni olmadan yüklenemez
check("izinsiz yükleme reddedilir", (await errCode(A.upload(`feedVideos/${A.uid}/abcd1234.mp4`, bytes))) === "storage/unauthorized");
const { path } = await A.call("feedVideoSlot", { type: "video/mp4" });
check("yükleme izni oyuncunun klasöründe", new RegExp(`^feedVideos/${A.uid}/[a-z0-9]+\\.mp4$`).test(path), path);
check("kullanılmamış izin tekrar istenince aynısı verilir (hak düşmez)", (await A.call("feedVideoSlot", { type: "video/mp4" })).path === path);
check("aynı gün ikinci video izni verilmez (günde 1)", (await errCode(A.call("feedVideoSlot", { type: "video/webm" }))) === "videoDailyLimit");
check("izinsiz başka ada yüklenemez", (await errCode(A.upload(`feedVideos/${A.uid}/baska123.mp4`, bytes))) === "storage/unauthorized");
check("başkasının klasörüne yüklenemez", (await errCode(B.upload(path, bytes))) === "storage/unauthorized");
check("video olmayan dosya yüklenemez", (await errCode(A.upload(path, bytes, "image/png"))) === "storage/unauthorized");
check("10 MB'tan büyük video yüklenemez", (await errCode(A.upload(path, new Uint8Array(10 * 1024 * 1024 + 1)))) === "storage/unauthorized");
{ const r = await A.upload(path, bytes).then(() => "BAŞARI", (e) => e.code + " " + e.message + " " + (e.customData?.serverResponse ?? "")); check("izin verilen ada video yüklenir", r === "BAŞARI", r); }

// feedPost doğrulaması
const v = (o = {}) => ({ path, poster, duration: 12.34, ...o });
check("15 sn'den uzun video reddedilir", (await errCode(A.call("feedPost", { kind: "moment", text: "", video: v({ duration: 20 }) }))) === "badVideo");
check("geçersiz kapak reddedilir", (await errCode(A.call("feedPost", { kind: "moment", text: "", video: v({ poster: "data:text/html;base64,PGI+" }) }))) === "badVideo");
check("resim ve video birlikte olmaz", (await errCode(A.call("feedPost", { kind: "moment", text: "", image: poster, video: v() }))) === "badRequest");
await resetRate(B.uid);
const bs = await B.call("feedVideoSlot", { type: "video/mp4" }); await B.upload(bs.path, bytes);
check("başkasının videosu paylaşılamaz", (await errCode(A.call("feedPost", { kind: "moment", text: "", video: v({ path: bs.path }) }))) === "badVideo");
const p = await A.call("feedPost", { kind: "moment", text: "", video: v() });
check("yazısız videolu paylaşım yayımlanır", !!p?.id);
const got = (await B.call("feedList", {})).list.find((x) => x.id === p.id);
check("akışta kapak ve süre gelir, dosya yolu gelmez", got?.video?.poster === poster && got.video.duration === 12.3 && !("path" in got.video) && !got.video.removed, JSON.stringify(got?.video ?? null).slice(0, 80));
check("izin kullanıldı: aynı videoyla ikinci paylaşım olmaz", (await errCode((async () => { await resetRate(A.uid); await patch(`feedRate/${A.uid}`, {}); return A.call("feedPost", { kind: "moment", text: "", video: v() }); })())) === "badVideo");
const store1 = Number((await getDoc("feedVideoStats/store")).fields?.bytes?.integerValue ?? 0);
check("toplam depolama sayılır", store1 === 4096, String(store1));

// İzleme adresi ve günlük izlenme tavanı
const u = await B.call("feedVideoUrl", { id: p.id });
check("izleme adresini sunucu verir", typeof u.url === "string" && u.url.includes("token="), String(u.url).slice(0, 60));
check("adresle video indirilir", (await fetch(u.url)).status === 200);
check("oyuncular doğrudan (adressiz) okuyamaz", (await errCode((await import("firebase/storage")).getBytes(ref(getStorage(initializeApp({ projectId: "demo-cinali", apiKey: "demo-key", storageBucket: BUCKET }, "x")), path)).catch((e) => { throw e; }))) !== "BAŞARI");
await patch("feedVideoStats/views", { day: { stringValue: new Date().toISOString().slice(0, 10) }, bytes: { integerValue: String(900 * 1024 * 1024 - 100) } });
check("günlük izlenme tavanı dolunca adres verilmez", (await errCode(B.call("feedVideoUrl", { id: p.id }))) === "videoViewLimit");
await patch("feedVideoStats/views", { day: { stringValue: "2000-01-01" }, bytes: { integerValue: String(900 * 1024 * 1024) } });
check("ertesi gün sayaç sıfırlanır", typeof (await B.call("feedVideoUrl", { id: p.id })).url === "string");

// Depolama tavanı: dolunca en eski video kaldırılır, paylaşım kalır
await patch("feedVideoStats/store", { bytes: { integerValue: String(4 * 1024 ** 3 - 100) } });
const bp = await B.call("feedPost", { kind: "moment", text: "Bora'nın videosu", video: { path: bs.path, poster, duration: 5 } });
const l2 = (await B.call("feedList", {})).list;
check("depolama dolunca en eski video kaldırılır, paylaşımı ve kapağı kalır", l2.find((x) => x.id === p.id)?.video?.removed === true && !(await exists(path)), JSON.stringify(l2.find((x) => x.id === p.id)?.video ?? null).slice(0, 60));
check("yeni video paylaşılır", !!bp?.id && l2.find((x) => x.id === bp.id)?.video?.removed !== true && (await exists(bs.path)));
check("kaldırılan video için adres verilmez", (await B.call("feedVideoUrl", { id: p.id })).url === null);

// Silme
await B.call("feedDelete", { id: bp.id });
check("paylaşım silinince video da silinir", !(await exists(bs.path)));
await patch(`feedRate/${A.uid}`, {});
await A.call("deleteAccount", {});
check("hesap silinince video izni ve dosyaları silinir", !(await getDoc(`feedVideoSlots/${A.uid}`)).fields);

console.log(ok ? "HEPSİ GEÇTİ" : "HATA VAR");
process.exit(ok ? 0 : 1);
