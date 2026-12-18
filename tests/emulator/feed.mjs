// Emülatöre karşı Akış: paylaşım, resim, beğeni, yorum, filtreler, hız sınırı, engelleme, şikâyet, silme
// node tests/emulator/feed.mjs
import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInAnonymously } from "firebase/auth";
import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";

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
const BASE = "http://127.0.0.1:8080/v1/projects/demo-cinali/databases/(default)/documents";
const owner = { Authorization: "Bearer owner", "Content-Type": "application/json" };
const del = (path) => fetch(`${BASE}/${path}`, { method: "DELETE", headers: owner });
// Hız sınırını test için sıfırla (60 sn beklemeden)
const resetRate = (uid) => del(`feedRate/${uid}`);
const errCode = (p) => p.then(() => "BAŞARI", (e) => e.details?.code ?? e.code);
let ok = true;
const check = (label, cond, extra = "") => { console.log(`${cond ? "✓" : "✗"} ${label}${extra ? " — " + extra : ""}`); if (!cond) ok = false; };

const A = await client("Ayşe"), B = await client("Bora"), C = await client("Can"), D = await client("Deniz");
await A.call("testSetStats", { played: 10, won: 4 });

// Paylaşım: seviye ve oyun sayıları sunucudan gelir
const p1 = await A.call("feedPost", { kind: "duel", text: "Benimle 10.000'lik düello yapmak isteyen yorum yazsın!", favorite: "uzay", rate: 99 });
let f = await B.call("feedList", {});
let post = f.list.find((x) => x.id === p1.id);
check("paylaşım genel akışta görünür", !!post && post.kind === "duel" && post.author.name === "Ayşe" && post.author.uid === A.uid);
check("seviye sunucudaki kayıttan (%40), istemcinin yazdığı değil", post?.author.rate === 40 && post.author.played === 10 && post.author.won === 4, JSON.stringify(post?.author));
check("favori oyun kaydedilir", post?.author.favorite === "uzay");
check("hızlı ikinci paylaşım reddedilir", (await errCode(A.call("feedPost", { kind: "text", text: "tekrar" }))) === "tooFast");
await resetRate(A.uid);
check("küfürlü paylaşım yayımlanmaz", (await errCode(A.call("feedPost", { kind: "text", text: "amk" }))) === "commentBlocked");
await resetRate(A.uid);
check("bağlantılı paylaşım yayımlanmaz", (await errCode(A.call("feedPost", { kind: "text", text: "bakın www.ornek.com" }))) === "noLinks");
await resetRate(A.uid);
check("boş paylaşım reddedilir", (await errCode(A.call("feedPost", { kind: "text", text: "  " }))) === "badRequest");
check("geçersiz resim reddedilir", (await errCode(A.call("feedPost", { kind: "moment", text: "", image: "data:text/html;base64,PGI+" }))) === "badImage");
await resetRate(A.uid);
check("çok büyük resim reddedilir", (await errCode(A.call("feedPost", { kind: "moment", text: "", image: "data:image/jpeg;base64," + "A".repeat(810000) }))) === "badImage");
const img = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP" + "A".repeat(200);
const p2 = await A.call("feedPost", { kind: "moment", text: "Kazandım!", image: img });
check("resimli oyun anı paylaşılır", (await B.call("feedList", {})).list.find((x) => x.id === p2.id)?.image === img);

// Beğeni
let r = await B.call("feedLike", { id: p1.id, on: true });
check("beğeni +1", r.likes === 1 && r.liked);
r = await B.call("feedLike", { id: p1.id, on: true });
check("aynı oyuncu ikinci kez sayılmaz", r.likes === 1);
r = await C.call("feedLike", { id: p1.id, on: true });
check("başka oyuncu +1", r.likes === 2);
r = await C.call("feedLike", { id: p1.id, on: false });
check("beğeniyi geri al", r.likes === 1);
check("beğendim bilgisi oyuncuya özel", (await B.call("feedList", {})).list.find((x) => x.id === p1.id).liked === true && (await C.call("feedList", {})).list.find((x) => x.id === p1.id).liked === false);

// Yorum
const c1 = await B.call("feedComment", { id: p1.id, text: "Ben varım!" });
f = await A.call("feedList", {});
post = f.list.find((x) => x.id === p1.id);
check("yorum görünür, sayı 1", post.commentCount === 1 && post.comments[0]?.text === "Ben varım!" && post.comments[0].author.uid === B.uid);
check("küfürlü yorum yayımlanmaz", (await errCode(C.call("feedComment", { id: p1.id, text: "salak" }))) === "commentBlocked");
check("hızlı ikinci yorum reddedilir", (await errCode(B.call("feedComment", { id: p1.id, text: "Hadi" }))) === "tooFast");

// Özel paylaşım: söz, düşünce, resim; uygunsuz ve +18 içerik paylaşılmaz
await resetRate(C.uid);
const quote = "data:image/jpeg;base64," + "A".repeat(2000);
const pp = await C.call("feedPost", { kind: "personal", text: "En tehlikeli insan tipi az anlayan, çok inanandır. Anton Çehov", image: quote });
check("özel paylaşım (söz + resim) yayımlanır", (await C.call("feedList", {})).list.find((x) => x.id === pp.id)?.kind === "personal");
await resetRate(C.uid);
check("+18 yazılı paylaşım reddedilir", (await errCode(C.call("feedPost", { kind: "personal", text: "+18 sohbet isteyen yazsın" }))) === "adultContent");
await resetRate(C.uid);
check("cinsel içerikli paylaşım reddedilir", (await errCode(C.call("feedPost", { kind: "personal", text: "seksi fotoğraflarım burada" }))) === "adultContent");
await resetRate(D.uid);
check("+18 yorum reddedilir", (await errCode(D.call("feedComment", { id: pp.id, text: "porno" }))) !== "BAŞARI");
await resetRate(C.uid); await resetRate(D.uid);
check("seksen (80) gibi masum sözcük reddedilmez", (await errCode(C.call("feedPost", { kind: "personal", text: "Seksen yaşında okey şampiyonu oldum" }))) === "BAŞARI");
await resetRate(C.uid);

// Oyuncunun akış sayfası
await resetRate(B.uid);
const pb = await B.call("feedPost", { kind: "text", text: "Bora'nın paylaşımı" });
const onlyA = await C.call("feedList", { uid: A.uid });
check("oyuncunun sayfasında yalnızca onun paylaşımları", onlyA.list.length === 2 && onlyA.list.every((x) => x.author.uid === A.uid));
check("oyuncu sayfasında takipçi ve takip sayısı (0 / 0)", onlyA.followers === 0 && onlyA.following === 0);
await A.call("sendFriendRequest", { targetUid: B.uid });
await A.call("sendFriendRequest", { targetUid: C.uid });
check("takip: kendi arkadaş listesindeki kişi sayısı", (await C.call("feedList", { uid: A.uid })).following === 2);
await D.call("sendFriendRequest", { targetUid: A.uid });
await B.call("sendFriendRequest", { targetUid: A.uid });
{
  const fa = await C.call("feedList", { uid: A.uid });
  check("takipçi: onu listesine ekleyenler", fa.followers === 2 && fa.following === 2);
}
await D.call("removeFriend", { friendUid: A.uid });
await B.call("removeFriend", { friendUid: A.uid });
check("genel akışta takipçi sayısı gönderilmez", (await C.call("feedList", {})).followers == null);
await A.call("removeFriend", { friendUid: B.uid }).catch(() => {});
await A.call("removeFriend", { friendUid: C.uid }).catch(() => {});

// Silme yetkileri
check("başkasının paylaşımı silinemez", (await errCode(C.call("feedDelete", { id: p1.id }))) === "badRequest");
check("başkasının yorumu (paylaşım sahibi değilse) silinemez", (await errCode(C.call("feedDeleteComment", { id: p1.id, cid: c1.id }))) === "badRequest");
await A.call("feedDeleteComment", { id: p1.id, cid: c1.id });
post = (await A.call("feedList", {})).list.find((x) => x.id === p1.id);
check("paylaşım sahibi yorumu silebilir", post.commentCount === 0 && post.comments.length === 0);

// Engelleme: engellenen oyuncunun paylaşımı görünmez, ona yorum yapılamaz
await D.call("blockPlayer", { targetUid: B.uid, name: "Bora" });
check("engellediği oyuncunun paylaşımı görünmez", !(await D.call("feedList", {})).list.some((x) => x.id === pb.id));
await resetRate(D.uid);
const pd = await D.call("feedPost", { kind: "text", text: "Deniz burada" });
check("engellenen, engelleyenin paylaşımını görmez", !(await B.call("feedList", {})).list.some((x) => x.id === pd.id));
check("engellenen, engelleyenin paylaşımına yorum yapamaz", (await errCode(B.call("feedComment", { id: pd.id, text: "Merhaba" }))) === "blocked");

// Şikâyet: 3 farklı oyuncu şikâyet edince gizlenir
check("kendi paylaşımını şikâyet edemez", (await errCode(B.call("feedReport", { id: pb.id }))) === "badRequest");
const E = await client("Ece");
await A.call("feedReport", { id: pb.id });
await A.call("feedReport", { id: pb.id });
await C.call("feedReport", { id: pb.id });
check("2 şikâyette görünür (aynı kişi iki kez sayılmaz)", (await C.call("feedList", {})).list.some((x) => x.id === pb.id));
const rep = await E.call("feedReport", { id: pb.id });
check("3. şikâyette gizlenir", rep.hidden === true && !(await C.call("feedList", {})).list.some((x) => x.id === pb.id));

// Profil fotoğrafı: akışta paylaşımın ve yorumun yanında görünür
const photo = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ" + "B".repeat(300);
check("geçersiz fotoğraf reddedilir", (await errCode(C.call("setProfilePhoto", { photo: "data:text/html;base64,PGI+" }))) === "badImage");
check("çok büyük fotoğraf reddedilir", (await errCode(C.call("setProfilePhoto", { photo: "data:image/jpeg;base64," + "A".repeat(90000) }))) === "badImage");
await C.call("setProfilePhoto", { photo });
await resetRate(C.uid);
const pc = await C.call("feedPost", { kind: "text", text: "Fotoğraflı paylaşım" });
await C.call("feedComment", { id: pc.id, text: "kendi yorumum" });
let cp = (await A.call("feedList", {})).list.find((x) => x.id === pc.id);
check("fotoğraf paylaşımda ve yorumda görünür", cp?.author.photo === photo && cp.comments[0]?.author.photo === photo);
await C.call("setProfilePhoto", { photo: null });
cp = (await A.call("feedList", {})).list.find((x) => x.id === pc.id);
check("'göster' kapanınca fotoğraf akıştan kalkar", cp?.author.photo === null);
check("Facebook resmi bağlantısı kabul edilir", (await C.call("setProfilePhoto", { photo: "https://platform-lookaside.fbsbx.com/platform/profilepic/?asid=1" })).ok === true);
check("başka sitenin bağlantısı reddedilir", (await errCode(C.call("setProfilePhoto", { photo: "https://ornek.com/a.jpg" }))) === "badImage");
await C.call("setProfilePhoto", { photo });
check("kendi fotoğrafını şikâyet edemez", (await errCode(C.call("reportPhoto", { uid: C.uid }))) === "badRequest");
await A.call("reportPhoto", { uid: C.uid });
await A.call("reportPhoto", { uid: C.uid });
await B.call("reportPhoto", { uid: C.uid });
check("2 şikâyette fotoğraf durur", (await A.call("feedList", {})).list.find((x) => x.id === pc.id)?.author.photo === photo);
const rp = await E.call("reportPhoto", { uid: C.uid });
check("3. şikâyette fotoğraf kaldırılır", rp.removed === true && (await A.call("feedList", {})).list.find((x) => x.id === pc.id)?.author.photo === null);
check("kaldırılan oyuncu 24 saat yeni fotoğraf koyamaz", (await errCode(C.call("setProfilePhoto", { photo }))) === "photoBlocked");

// Sahibi kendi paylaşımını siler; hesap silinince paylaşımlar da gider
await A.call("feedDelete", { id: p2.id });
check("sahibi paylaşımını silebilir", !(await C.call("feedList", {})).list.some((x) => x.id === p2.id));
await resetRate(C.uid);
await C.call("feedComment", { id: p1.id, text: "Ben de varım" });
await A.call("deleteAccount", {});
f = await C.call("feedList", {});
check("hesap silinince paylaşımları da silinir", !f.list.some((x) => x.author.uid === A.uid));

console.log(ok ? "\nHEPSİ GEÇTİ" : "\nHATA VAR");
process.exit(ok ? 0 : 1);
