/**
 * Akış: oyuncuların herkese açık paylaşımları (yazı, düello çağrısı, oyun anı), beğeniler ve yorumlar.
 *
 * Firestore (istemci doğrudan okuyamaz/yazamaz; her şey bu fonksiyonlardan geçer):
 *  feedPosts/{id}                       { uid, name, kind, text, image, rate, played, won, favorite, at, hidden, reports, likes, comments, ip }
 *  feedPosts/{id}/likes/{uid}           { at }
 *  feedPosts/{id}/comments/{cid}        { uid, name, rate, text, at, hidden, reports, ip }
 *  feedPosts/{id}/reports/{uid}         { at }                 (paylaşım şikâyeti)
 *  feedPosts/{id}/comments/{cid}/reports/{uid}                 (yorum şikâyeti)
 *  feedRate/{uid}                       { post: {last, dayStart, count}, comment: {…}, video: {…} }
 *  feedVideoStats/store                 { bytes }                (sunucudaki videoların toplamı)
 *  feedVideoStats/views                 { day, bytes }           (bugün izlenen video baytı)
 *
 * Kurallar:
 *  - Yazı en fazla 280, yorum 200 karakter; bağlantı yok; küfür, hakaret ve yasa dışı içerik
 *    filtresi (Türkçe + gönderenin arayüz dili). Takılan yazı HİÇ yayımlanmaz.
 *  - Resim (oyun anı, kart, galeriden resim; telefonda en uzun kenar 1080 px): yalnızca JPEG/PNG data URL,
 *    en fazla 800 KB (Firestore belgesi 1 MB sınırının altında kalır).
 *  - Hız sınırı: paylaşım en az 60 sn arayla ve günde en fazla 10; yorum 15 sn arayla, günde 60.
 *  - Kısa video (Firebase Storage): şimdilik yalnızca Sosyete seviyesi (%76+, en az 10 oyun);
 *    en çok 15 sn ve 5 MB, oyuncu başına günde 1. Ücretsiz payın
 *    aşılmaması için toplam depolama 4 GB'ı geçmez (dolunca en eski videolar kaldırılır, paylaşım ve
 *    kapak resmi kalır) ve bütün oyuncular günde en çok 900 MB video izleyebilir (dolunca ertesi gün).
 *  - Sohbet yasağı ya da hesap yasağı olan paylaşım/yorum yapamaz.
 *  - Şikâyet: 3 farklı oyuncu şikâyet edince paylaşım/yorum gizlenir ve denetime (moderation) düşer.
 *  - Engellenen (iki yönde) oyuncunun paylaşımları ve yorumları görünmez; ona yorum yapılamaz.
 *  - Silme: paylaşımı sahibi ya da yönetici; yorumu yazanı, paylaşımın sahibi ya da yönetici siler.
 *  - Seviye ve oyun sayıları sunucudaki kayıttan alınır (istemci yazamaz).
 *  - Profil fotoğrafı (users/{uid}.photo, setProfilePhoto): oyuncu "Profil fotoğrafını göster"i
 *    açık tuttuğu sürece akışta görünür; 3 farklı oyuncu şikâyet edince kaldırılır ve denetime düşer.
 */
import { FieldValue, Timestamp, type DocumentReference } from "firebase-admin/firestore";
import { randomUUID } from "node:crypto";
import { getStorage } from "firebase-admin/storage";
import { onCall } from "firebase-functions/v2/https";
import { LANGS } from "../../src/game/lang";
import { canPostVideo, ratePercent, VIDEO_MIN_GAMES, VIDEO_MIN_RATE } from "../../src/economy/tables";
import { PROFILE_VIEW_PRICE } from "../../src/economy/config";
import { type WalletDoc, applyTx, db, fail, uidOf, walletRef } from "./common";
import { containsInsult, containsLink, containsProfanity } from "./profanity";
import { containsAdult } from "./adult";
import { containsContact } from "./contact";
import { illegalCategory } from "./illegal";
import { assertActive, isAdmin } from "./admin";
import { blockRef } from "./blocks";

export const FEED_POST_MAX = 280;
export const FEED_COMMENT_MAX = 500; // kullanıcının isteği: 200 → 500
export const FEED_IMAGE_MAX = 800_000;
const PAGE = 15;
const COMMENTS_SHOWN = 30;
const REPORTS_TO_HIDE = 3;
const DAY = 24 * 60 * 60_000;
const LIMITS = { post: { gap: 60_000, perDay: 10 }, comment: { gap: 15_000, perDay: 60 }, video: { gap: 0, perDay: 1 } } as const;
const KINDS = ["text", "duel", "moment", "personal"] as const;
/** "En çok oynadığı oyun": istemcinin gönderebileceği oyun kodları (her oyuncu kendi dilinde görür). */
const FAVORITES = ["okey", "w101", "uzay", "cifte", "pisti", "tavla", "numokey", "batak"];

const posts = () => db.collection("feedPosts");
const postRef = (id: string) => posts().doc(id || "x");
const str = (v: unknown, max = 128) => (typeof v === "string" ? v.slice(0, max) : "");
const clean = (v: unknown) => String(v ?? "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
const ms = (v: unknown) => (v as Timestamp | undefined)?.toMillis?.() ?? Date.now();

async function userOf(uid: string) {
  const u = (await db.collection("users").doc(uid).get()).data() ?? {};
  assertActive(u);
  return u;
}

/** Yazıyı denetler: bağlantı, yasa dışı içerik (denetime kaydedilir), küfür/hakaret. */
async function checkText(uid: string, user: Record<string, unknown>, text: string, uiLang: string, ip: string | null, where: string) {
  const bannedUntil = (user.chatBannedUntil as number | undefined) ?? 0;
  if (bannedUntil > Date.now()) fail("chatBanned", { h: Math.max(1, Math.ceil((bannedUntil - Date.now()) / 3_600_000)) }, "permission-denied");
  if (!text) return;
  const langs = ["tr", ...(uiLang in LANGS && uiLang !== "tr" ? [uiLang] : [])];
  if (containsLink(text)) fail("noLinks", {}, "invalid-argument");
  // Telefon numarası, sosyal medya / mesajlaşma hesabı ve e-posta paylaşılamaz
  if (containsContact(text)) fail("noContact", {}, "invalid-argument");
  const category = illegalCategory(text);
  if (category) {
    await db.collection("moderation").add({ uid, name: (user.name as string) || "?", tableId: where, text, category, ip, strikes: 0, at: FieldValue.serverTimestamp(), status: "open" });
    fail("illegalContent", {}, "permission-denied");
  }
  if (containsProfanity(text, langs) || containsInsult(text, langs)) fail("commentBlocked", {}, "invalid-argument");
  // Uygunsuz ve +18 içerik paylaşılmaz
  if (containsAdult(text)) fail("adultContent", {}, "invalid-argument");
}

/** Hız sınırı (işlem içinde). */
async function takeRate(t: FirebaseFirestore.Transaction, uid: string, ...kinds: (keyof typeof LIMITS)[]) {
  const ref = db.collection("feedRate").doc(uid);
  const now = Date.now();
  const all = (await t.get(ref)).data() ?? {};
  const out: Record<string, unknown> = {};
  for (const kind of kinds) {
    const r = (all[kind] as { last: number; dayStart: number; count: number } | undefined) ?? { last: 0, dayStart: now, count: 0 };
    if (now - r.last < LIMITS[kind].gap) fail("tooFast", {}, "resource-exhausted");
    let { dayStart, count } = r;
    if (now - dayStart > DAY) { dayStart = now; count = 0; }
    if (count >= LIMITS[kind].perDay) fail(kind === "post" ? "feedDailyLimit" : kind === "video" ? "videoDailyLimit" : "commentDailyLimit", { n: LIMITS[kind].perDay }, "resource-exhausted");
    out[kind] = { last: now, dayStart, count: count + 1 };
  }
  t.set(ref, out, { merge: true });
}

/**
 * Görünmeyecek oyuncular: izleyenin engelledikleri ve verilen yazarlardan izleyeni engellemiş olanlar.
 * (Engel kaydı engelleyenin altında durduğu için ters yön yazar başına bir okumayla bakılır.)
 */
async function hiddenUids(uid: string, authors: Iterable<string>): Promise<Set<string>> {
  const mine = await db.collection("users").doc(uid).collection("blocks").get();
  const out = new Set(mine.docs.map((d) => d.id));
  const rest = [...new Set(authors)].filter((a) => a && a !== uid && !out.has(a));
  const rev = await Promise.all(rest.map((a) => blockRef(a, uid).get()));
  rest.forEach((a, i) => { if (rev[i].exists) out.add(a); });
  return out;
}

function authorOf(d: Record<string, unknown>, photos: Map<string, string | null>) {
  return {
    uid: d.uid as string,
    name: (d.name as string) || "?",
    photo: photos.get(d.uid as string) ?? null,
    rate: Number(d.rate ?? 0),
    played: Number(d.played ?? 0),
    won: Number(d.won ?? 0),
    favorite: (d.favorite as string | null) ?? null,
  };
}

/**
 * Akış sayfası: en yeni paylaşımlar (gizlenenler ve engellenenler hariç), her birinde son yorumlar.
 * uid verilirse yalnızca o oyuncunun paylaşımları (oyuncunun akış sayfası). before: sayfalama (ms).
 */
export const feedList = onCall(async (req) => {
  const uid = uidOf(req);
  const only = str(req.data?.uid);
  const before = Number(req.data?.before ?? 0);
  let q = posts().where("hidden", "==", false);
  if (only) q = q.where("uid", "==", only);
  q = q.orderBy("at", "desc");
  if (before > 0) q = q.startAfter(Timestamp.fromMillis(before));
  // Oyuncu sayfasında takipçi sayısı
  // Başkasının sayfasını açmak "profiline bakanlar" listesine yazılır (yalnızca ilk sayfa)
  if (only && !before && only !== uid) await recordView(only, uid);
  const [snap, admin, follow, iFollow, views, chipsWon] = await Promise.all([
    q.limit(PAGE).get(),
    isAdmin(uid, req),
    only && !before ? followCounts(only) : Promise.resolve(undefined),
    // Oyuncu sayfasındaki "Takip et" düğmesi: izleyen bu oyuncuyu takip ediyor mu?
    only && !before && only !== uid ? db.collection("users").doc(uid).collection("friends").doc(only).get().then((d) => d.exists) : Promise.resolve(undefined),
    // Kendi sayfamda: profilime toplam bakış sayısı
    only && !before && only === uid ? db.collection("users").doc(uid).get().then((d) => Number(d.data()?.viewsTotal ?? 0)) : Promise.resolve(undefined),
    // Oyuncu sayfasında: bugüne kadar masalardan kazandığı toplam çip ("Kazanılan çip")
    only && !before ? db.collection("users").doc(only).get().then((d) => Number(d.data()?.chipsWon ?? 0)) : Promise.resolve(undefined),
  ]);
  const loaded = await Promise.all(snap.docs.map(async (d) => {
    const [liked, cs] = await Promise.all([
      d.ref.collection("likes").doc(uid).get(),
      d.ref.collection("comments").where("hidden", "==", false).orderBy("at", "desc").limit(COMMENTS_SHOWN).get(),
    ]);
    return { d, liked, cs };
  }));
  const authors = loaded.flatMap(({ d, cs }) => [d.data().uid as string, ...cs.docs.map((c) => c.data().uid as string)]);
  const [hide, photos] = await Promise.all([hiddenUids(uid, authors), photosOf(authors)]);
  const list = loaded.filter(({ d }) => !hide.has(d.data().uid as string)).map(({ d, liked, cs }) => {
    const p = d.data();
    return {
      id: d.id,
      kind: p.kind as string,
      author: authorOf(p, photos),
      text: (p.text as string) ?? "",
      image: (p.image as string | null) ?? undefined,
      video: publicVideo(p.video),
      at: ms(p.at),
      likes: Number(p.likes ?? 0),
      liked: liked.exists,
      commentCount: Number(p.comments ?? 0),
      comments: cs.docs.filter((c) => !hide.has(c.data().uid as string)).reverse().map((c) => {
        const x = c.data();
        return { id: c.id, author: authorOf(x, photos), text: x.text as string, at: ms(x.at) };
      }),
    };
  });
  return { list, admin, ...follow, ...(iFollow === undefined ? {} : { iFollow }), ...(views === undefined ? {} : { views }), ...(chipsWon === undefined ? {} : { chipsWon }), more: snap.size === PAGE, next: snap.size ? ms(snap.docs[snap.size - 1].data().at) : 0 };
});

/**
 * Takip sayıları: takipçi = oyuncuyu arkadaş listesine ekleyenler, takip = oyuncunun kendi listesindekiler.
 * Arkadaş kaydındaki fid alanı eklenen oyuncunun kimliğidir (users/{ekleyen}/friends/{fid}).
 */
export async function followCounts(uid: string): Promise<{ followers: number; following: number }> {
  const [following, followers] = await Promise.all([
    db.collection("users").doc(uid).collection("friends").count().get(),
    db.collectionGroup("friends").where("fid", "==", uid).count().get(),
  ]);
  return { followers: followers.data().count, following: following.data().count };
}

export const FOLLOW_LIST_MAX = 200;

/**
 * Takipçi ya da takip listesi: kind "followers" (oyuncuyu ekleyenler) ya da "following" (oyuncunun listesi).
 * En çok 200 kişi; engellenenler gösterilmez. Ad, fotoğraf ve seviye oyuncunun kendi kaydından alınır.
 */
export const followList = onCall(async (req) => {
  const me = uidOf(req);
  const uid = str(req.data?.uid);
  const kind = req.data?.kind === "following" ? "following" : "followers";
  if (!uid) fail("badRequest", {}, "invalid-argument");
  // Sayfa sayfa: en yeniden eskiye 200'er kişi; "after" bir önceki sayfanın son kaydı ("Daha fazla göster")
  const after = str(req.data?.after);
  let q = kind === "following"
    ? db.collection("users").doc(uid).collection("friends").orderBy("since", "desc")
    : db.collectionGroup("friends").where("fid", "==", uid).orderBy("since", "desc");
  if (after) {
    if (!/^users\/[^/]+\/friends\/[^/]+$/.test(after)) fail("badRequest", {}, "invalid-argument");
    const cur = await db.doc(after).get();
    if (cur.exists) q = q.startAfter(cur);
  }
  const snap = await q.select("since").limit(FOLLOW_LIST_MAX).get();
  const next = snap.docs.length === FOLLOW_LIST_MAX ? snap.docs[snap.docs.length - 1].ref.path : null;
  const ids = [...new Set(snap.docs.map((d) => (kind === "following" ? d.id : d.ref.parent.parent?.id ?? "")).filter(Boolean))];
  if (!ids.length) return { list: [], next };
  const [hide, docs] = await Promise.all([hiddenUids(me, ids), db.getAll(...ids.map((id) => db.collection("users").doc(id)))]);
  const list = docs.filter((d) => d.exists && !hide.has(d.id)).map((d) => {
    const u = d.data() ?? {};
    const played = Number(u.gamesPlayed ?? 0), won = Number(u.gamesWon ?? 0);
    return { uid: d.id, name: (u.name as string) || "?", photo: (u.photo as string | undefined) ?? null, rate: ratePercent(won, played), played, won, favorite: null };
  });
  list.sort((a, b) => a.name.localeCompare(b.name, "tr"));
  return { list, next };
});

/**
 * Profiline bakanlar: users/{sahip}/views/{bakan} { vid, key, count, first, last, revealed }.
 * Sahibe bakanın kimliği gönderilmez; yalnızca rastgele anahtar (key), sayı ve zaman. Adı ve fotoğrafı
 * 100 çip karşılığında açılır (revealed). Toplam bakış users/{sahip}.viewsTotal.
 */
const viewsOf = (uid: string) => db.collection("users").doc(uid).collection("views");
export const VIEWS_SHOWN = 100;

async function recordView(owner: string, viewer: string) {
  const ownerRef = db.collection("users").doc(owner);
  const ref = viewsOf(owner).doc(viewer);
  try {
    await db.runTransaction(async (t) => {
      const [o, v] = await Promise.all([t.get(ownerRef), t.get(ref)]);
      if (!o.exists) return;
      const now = Date.now();
      if (v.exists) t.update(ref, { count: FieldValue.increment(1), last: now });
      else t.set(ref, { vid: viewer, key: randomUUID().replace(/-/g, "").slice(0, 16), count: 1, first: now, last: now, revealed: false });
      t.update(ownerRef, { viewsTotal: FieldValue.increment(1) });
    });
  } catch { /* bakış kaydı sayfayı engellemez */ }
}

/** Profilime bakanlar listesi: sort "recent" (en son) ya da "most" (en çok bakan). */
export const profileViews = onCall(async (req) => {
  const uid = uidOf(req);
  const sort = req.data?.sort === "most" ? "count" : "last";
  const [snap, me] = await Promise.all([
    viewsOf(uid).orderBy(sort, "desc").limit(VIEWS_SHOWN).get(),
    db.collection("users").doc(uid).get(),
  ]);
  const ids = snap.docs.map((d) => d.id);
  const hide = await hiddenUids(uid, ids);
  const docs = snap.docs.filter((d) => !hide.has(d.id));
  const open = docs.filter((d) => d.data().revealed === true);
  const users = open.length ? await db.getAll(...open.map((d) => db.collection("users").doc(d.id))) : [];
  const byId = new Map(users.map((u) => [u.id, u.data()]));
  const list = docs.map((d) => {
    const v = d.data();
    const base = { key: v.key as string, count: Number(v.count ?? 0), last: Number(v.last ?? 0), revealed: v.revealed === true };
    if (!base.revealed) return base;
    const u = byId.get(d.id) ?? {};
    const played = Number(u.gamesPlayed ?? 0), won = Number(u.gamesWon ?? 0);
    return { ...base, author: { uid: d.id, name: (u.name as string) || "?", photo: (u.photo as string | undefined) ?? null, rate: ratePercent(won, played), played, won, favorite: null } };
  });
  return { list, total: Number(me.data()?.viewsTotal ?? 0), price: PROFILE_VIEW_PRICE };
});

/** Gizli bir bakanın adını ve fotoğrafını aç: 100 çip. */
export const revealView = onCall(async (req) => {
  const uid = uidOf(req);
  const key = str(req.data?.key, 32);
  if (!key) fail("badRequest", {}, "invalid-argument");
  const vid = await db.runTransaction(async (t) => {
    const [q, w] = await Promise.all([t.get(viewsOf(uid).where("key", "==", key).limit(1)), t.get(walletRef(uid))]);
    const doc = q.docs[0];
    if (!doc) return fail("badRequest", {}, "not-found");
    if (doc.data().revealed === true) return doc.id;
    const wallet = w.data() as WalletDoc | undefined;
    if (!wallet) return fail("noWallet");
    if (wallet.balance < PROFILE_VIEW_PRICE) fail("notEnoughChips", { need: PROFILE_VIEW_PRICE, have: wallet.balance });
    applyTx(t, uid, wallet, -PROFILE_VIEW_PRICE, "profil-bakan");
    t.update(doc.ref, { revealed: true });
    return doc.id;
  });
  const u = (await db.collection("users").doc(vid).get()).data() ?? {};
  const played = Number(u.gamesPlayed ?? 0), won = Number(u.gamesWon ?? 0);
  return { author: { uid: vid, name: (u.name as string) || "?", photo: (u.photo as string | undefined) ?? null, rate: ratePercent(won, played), played, won, favorite: null } };
});

/** Yazarların profil fotoğrafları (users/{uid}.photo; oyuncu "Profil fotoğrafını göster"i kapatınca silinir). */
async function photosOf(uids: Iterable<string>): Promise<Map<string, string | null>> {
  const ids = [...new Set(uids)].filter(Boolean);
  const out = new Map<string, string | null>();
  if (!ids.length) return out;
  const docs = await db.getAll(...ids.map((id) => db.collection("users").doc(id)));
  docs.forEach((d) => out.set(d.id, (d.data()?.photo as string | undefined) ?? null));
  return out;
}

/** Paylaşım yap. Seviye ve oyun sayıları sunucudaki kayıttan alınır. */
export const feedPost = onCall(async (req) => {
  const uid = uidOf(req);
  const kind = str(req.data?.kind, 10);
  if (!(KINDS as readonly string[]).includes(kind)) fail("badRequest", {}, "invalid-argument");
  const text = clean(req.data?.text);
  if ([...text].length > FEED_POST_MAX) fail("textTooLong", { n: FEED_POST_MAX }, "invalid-argument");
  const rawImg = req.data?.image;
  const image = typeof rawImg === "string" && rawImg ? rawImg : null;
  if (image && (image.length > FEED_IMAGE_MAX || !/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(image))) fail("badImage", {}, "invalid-argument");
  const video = await checkVideo(uid, req.data?.video);
  if (image && video) fail("badRequest", {}, "invalid-argument");
  if (!text && !image && !video) fail("badRequest", {}, "invalid-argument");
  const fav = str(req.data?.favorite, 20);
  const user = await userOf(uid);
  const ip = req.rawRequest?.ip ?? null;
  await checkText(uid, user, text, str(req.data?.uiLang, 5), ip, "feed");
  const played = Number(user.gamesPlayed ?? 0), won = Number(user.gamesWon ?? 0);
  if (video) await makeRoom(video.size);
  return db.runTransaction(async (t) => {
    // Yükleme izni bu video için verilmiş olmalı; izin kullanılınca silinir (okumalar yazmalardan önce)
    const slot = video ? (await t.get(slotRef(uid))).data() : null;
    if (video && slot?.path !== video.path) fail("badVideo", {}, "invalid-argument");
    await takeRate(t, uid, "post");
    if (video) {
      t.delete(slotRef(uid));
      t.set(statsRef("store"), { bytes: FieldValue.increment(video.size) }, { merge: true });
    }
    const ref = posts().doc();
    t.create(ref, {
      uid, name: (user.name as string) || "?", kind, text, image, video: video ? { ...video, removed: false } : null,
      rate: ratePercent(won, played), played, won, favorite: FAVORITES.includes(fav) ? fav : null,
      at: FieldValue.serverTimestamp(), hidden: false, reports: 0, likes: 0, comments: 0, ip,
    });
    return { ok: true, id: ref.id };
  });
});

// ---- Kısa video (Firebase Storage: feedVideos/{uid}/{ad}) ----
export const VIDEO_MAX_BYTES = 5 * 1024 * 1024;
export const VIDEO_MAX_SEC = 15;
const VIDEO_POSTER_MAX = 80_000;

/**
 * Paylaşıma eklenen video: yol oyuncunun kendi klasöründe olmalı, dosya Storage'da bulunmalı
 * (en çok 20 MB, video türü), süre en çok 30 sn, kapak resmi küçük bir JPEG. Uygunsuz içerik
 * denetimi cihazda yapılır; şikâyet (3 kişi) paylaşımı gizler.
 */
async function checkVideo(uid: string, raw: unknown): Promise<{ path: string; poster: string; duration: number; size: number } | null> {
  if (raw == null) return null;
  const v = raw as Record<string, unknown>;
  const path = str(v.path, 200), poster = typeof v.poster === "string" ? v.poster : "";
  const duration = Number(v.duration);
  const okPath = new RegExp(`^feedVideos/${uid.replace(/[^A-Za-z0-9_-]/g, "")}/[A-Za-z0-9_-]{4,40}\\.(mp4|webm|mov)$`).test(path);
  const okPoster = poster.length <= VIDEO_POSTER_MAX && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(poster);
  if (!okPath || !okPoster || !(duration > 0 && duration <= VIDEO_MAX_SEC + 0.5)) fail("badVideo", {}, "invalid-argument");
  const [meta] = await getStorage().bucket().file(path).getMetadata().catch(() => [null]);
  const size = Number(meta?.size ?? 0);
  if (!meta || size <= 0 || size > VIDEO_MAX_BYTES || !String(meta.contentType ?? "").startsWith("video/")) fail("badVideo", {}, "invalid-argument");
  return { path, poster, duration: Math.round(duration * 10) / 10, size };
}

/** İstemciye giden video bilgisi (dosya yolu ve boyutu gönderilmez; adres feedVideoUrl ile alınır). */
function publicVideo(raw: unknown) {
  const v = raw as { poster?: string; duration?: number; removed?: boolean } | null | undefined;
  if (!v?.poster) return undefined;
  return { poster: v.poster, duration: Number(v.duration ?? 0), ...(v.removed ? { removed: true } : {}) };
}

/** Ücretsiz payın altında kalmak için tavanlar (Storage ücretsiz payı: 5 GB saklama, günde 1 GB indirme). */
export const VIDEO_STORE_MAX = 4 * 1024 ** 3;
export const VIDEO_VIEW_DAY_MAX = 900 * 1024 ** 2;
const statsRef = (id: "store" | "views") => db.collection("feedVideoStats").doc(id);
const today = () => new Date().toISOString().slice(0, 10);

/** Yeni video sığmazsa en eski videolar kaldırılır (paylaşım, yazı ve kapak resmi kalır). */
async function makeRoom(size: number) {
  for (let round = 0; round < 10; round++) {
    const used = Number((await statsRef("store").get()).data()?.bytes ?? 0);
    if (used + size <= VIDEO_STORE_MAX) return;
    const old = await posts().where("video.removed", "==", false).orderBy("at").limit(5).get();
    if (old.empty) return;
    for (const d of old.docs) await dropVideo(d.ref);
  }
}

/** Paylaşımın videosunu kaldırır (dosya silinir, toplamdan düşülür); paylaşım kalır. */
async function dropVideo(ref: DocumentReference) {
  const v = await db.runTransaction(async (t) => {
    const cur = (await t.get(ref)).data()?.video as { path?: string; size?: number; removed?: boolean } | undefined;
    if (!cur?.path || cur.removed) return null;
    t.update(ref, { "video.removed": true });
    t.set(statsRef("store"), { bytes: FieldValue.increment(-Number(cur.size ?? 0)) }, { merge: true });
    return cur;
  });
  if (v?.path) await deleteVideoFile(v.path);
}

const slotRef = (uid: string) => db.collection("feedVideoSlots").doc(uid);
const VIDEO_EXT: Record<string, string> = { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" };

/**
 * Video yükleme izni: oyuncu başına günde 1 (hak burada düşer). Storage kuralı yalnızca bu ada,
 * 30 dakika içinde yüklemeye izin verir. Kullanılmamış izin varsa aynısı verilir (hak düşmez);
 * süresi geçmiş, kullanılmamış iznin dosyası (yüklenip paylaşılmamışsa) silinir.
 */
export const feedVideoSlot = onCall(async (req) => {
  const uid = uidOf(req);
  const user = await userOf(uid);
  const bannedUntil = (user.chatBannedUntil as number | undefined) ?? 0;
  if (bannedUntil > Date.now()) fail("chatBanned", { h: Math.max(1, Math.ceil((bannedUntil - Date.now()) / 3_600_000)) }, "permission-denied");
  // Şimdilik yalnızca Sosyete seviyesi (başarı oranı %76+, en az 10 oyun)
  const won = Number(user.gamesWon ?? 0), played = Number(user.gamesPlayed ?? 0);
  if (!canPostVideo(won, played)) fail("videoSosyeteOnly", { need: VIDEO_MIN_RATE, games: VIDEO_MIN_GAMES, rate: ratePercent(won, played), played }, "permission-denied");
  const ext = VIDEO_EXT[str(req.data?.type, 30)] ?? "mp4";
  let stale: string | null = null;
  const path = await db.runTransaction(async (t) => {
    const cur = (await t.get(slotRef(uid))).data();
    if (cur && (cur.until as Timestamp).toMillis() > Date.now() + 5 * 60_000 && String(cur.path).endsWith("." + ext)) return cur.path as string;
    stale = (cur?.path as string | undefined) ?? null;
    await takeRate(t, uid, "video");
    const p = `feedVideos/${uid}/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}.${ext}`;
    t.set(slotRef(uid), { path: p, name: p.split("/").pop(), until: Timestamp.fromMillis(Date.now() + 30 * 60_000) });
    return p;
  });
  if (stale && stale !== path) await deleteVideoFile(stale);
  return { path };
});

/** Videonun izleme adresi: günlük toplam izlenme tavanı dolmadıysa verilir. */
export const feedVideoUrl = onCall(async (req) => {
  const uid = uidOf(req);
  await userOf(uid);
  const ref = postRef(str(req.data?.id));
  const p = (await ref.get()).data();
  const v = p?.video as { path?: string; size?: number; removed?: boolean } | undefined;
  if (!p || (p.hidden && p.uid !== uid) || !v?.path || v.removed) return { url: null };
  const size = Number(v.size ?? VIDEO_MAX_BYTES);
  await db.runTransaction(async (t) => {
    const d = (await t.get(statsRef("views"))).data();
    const used = d?.day === today() ? Number(d.bytes ?? 0) : 0;
    if (used + size > VIDEO_VIEW_DAY_MAX) fail("videoViewLimit", {}, "resource-exhausted");
    t.set(statsRef("views"), { day: today(), bytes: used + size });
  });
  const url = await downloadUrl(v.path).catch(() => null);
  return { url };
});

/** Firebase indirme adresi (dosyanın indirme anahtarıyla; anahtar yoksa bir tane eklenir). */
async function downloadUrl(path: string): Promise<string> {
  const file = getStorage().bucket().file(path);
  const [meta] = await file.getMetadata();
  let token = String((meta.metadata as Record<string, unknown> | undefined)?.firebaseStorageDownloadTokens ?? "").split(",")[0];
  if (!token) {
    token = randomUUID();
    await file.setMetadata({ metadata: { firebaseStorageDownloadTokens: token } });
  }
  const host = process.env.FIREBASE_STORAGE_EMULATOR_HOST ? `http://${process.env.FIREBASE_STORAGE_EMULATOR_HOST}` : "https://firebasestorage.googleapis.com";
  return `${host}/v0/b/${file.bucket.name}/o/${encodeURIComponent(path)}?alt=media&token=${token}`;
}

async function deleteVideoFile(path: string) {
  await getStorage().bucket().file(path).delete({ ignoreNotFound: true }).catch(() => {});
}

/** Beğen / beğeniyi geri al. */
export const feedLike = onCall(async (req) => {
  const uid = uidOf(req);
  const on = req.data?.on !== false;
  await userOf(uid);
  const ref = postRef(str(req.data?.id));
  const likeRef = ref.collection("likes").doc(uid);
  return db.runTransaction(async (t) => {
    const [p, l] = await Promise.all([t.get(ref), t.get(likeRef)]);
    if (!p.exists || p.data()?.hidden) fail("badRequest", {}, "not-found");
    let likes = Number(p.data()?.likes ?? 0);
    if (on && !l.exists) { t.set(likeRef, { at: FieldValue.serverTimestamp() }); likes += 1; }
    else if (!on && l.exists) { t.delete(likeRef); likes = Math.max(0, likes - 1); }
    t.update(ref, { likes });
    return { likes, liked: on };
  });
});

/** Yorum yaz. Engel olan (iki yönde) oyuncunun paylaşımına yorum yapılamaz. */
export const feedComment = onCall(async (req) => {
  const uid = uidOf(req);
  const text = clean(req.data?.text).replace(/\n+/g, " ");
  if (!text) fail("badRequest", {}, "invalid-argument");
  if ([...text].length > FEED_COMMENT_MAX) fail("textTooLong", { n: FEED_COMMENT_MAX }, "invalid-argument");
  const user = await userOf(uid);
  // 18 yaşından küçükler paylaşır ve beğenir, yorum yazamaz (kullanıcının kararı, 25.12.2026)
  if (user.adult === false) fail("commentAdultOnly", {}, "permission-denied");
  const ip = req.rawRequest?.ip ?? null;
  await checkText(uid, user, text, str(req.data?.uiLang, 5), ip, "feed");
  const ref = postRef(str(req.data?.id));
  const played = Number(user.gamesPlayed ?? 0), won = Number(user.gamesWon ?? 0);
  return db.runTransaction(async (t) => {
    const p = (await t.get(ref)).data();
    if (!p || p.hidden) fail("badRequest", {}, "not-found");
    const owner = p.uid as string;
    if (owner !== uid) {
      const [a, b] = await Promise.all([t.get(blockRef(uid, owner)), t.get(blockRef(owner, uid))]);
      if (a.exists || b.exists) fail("blocked", {}, "permission-denied");
    }
    await takeRate(t, uid, "comment");
    const c = ref.collection("comments").doc();
    t.create(c, { uid, name: (user.name as string) || "?", rate: ratePercent(won, played), played, won, text, at: FieldValue.serverTimestamp(), hidden: false, reports: 0, ip });
    t.update(ref, { comments: FieldValue.increment(1) });
    return { ok: true, id: c.id };
  });
});

/** Paylaşımı sil: sahibi ya da yönetici. Kayıt silinir (yorumlar ve beğeniler dahil). */
export const feedDelete = onCall(async (req) => {
  const uid = uidOf(req);
  const ref = postRef(str(req.data?.id));
  const p = (await ref.get()).data();
  if (!p) return { ok: true };
  if (p.uid !== uid && !(await isAdmin(uid, req))) fail("badRequest", {}, "permission-denied");
  await dropVideo(ref);
  await db.recursiveDelete(ref);
  return { ok: true };
});

/** Yorumu sil: yazanı, paylaşımın sahibi ya da yönetici. */
export const feedDeleteComment = onCall(async (req) => {
  const uid = uidOf(req);
  const ref = postRef(str(req.data?.id));
  const cRef = ref.collection("comments").doc(str(req.data?.cid) || "x");
  const [p, c] = await Promise.all([ref.get(), cRef.get()]);
  if (!p.exists || !c.exists) return { ok: true };
  if (c.data()?.uid !== uid && p.data()?.uid !== uid && !(await isAdmin(uid, req))) fail("badRequest", {}, "permission-denied");
  await db.runTransaction(async (t) => {
    const cur = await t.get(cRef);
    if (!cur.exists) return;
    if (!cur.data()?.hidden) t.update(ref, { comments: FieldValue.increment(-1) });
    t.delete(cRef);
  });
  await db.recursiveDelete(cRef);
  return { ok: true };
});

/** Paylaşımı ya da yorumu şikâyet et: 3 farklı oyuncu şikâyet edince gizlenir ve denetime düşer. */
export const feedReport = onCall(async (req) => {
  const uid = uidOf(req);
  await userOf(uid);
  const post = postRef(str(req.data?.id));
  const cid = str(req.data?.cid);
  const ref: DocumentReference = cid ? post.collection("comments").doc(cid) : post;
  const repRef = ref.collection("reports").doc(uid);
  return db.runTransaction(async (t) => {
    const [d, rep] = await Promise.all([t.get(ref), t.get(repRef)]);
    const data = d.data();
    if (!data) fail("badRequest", {}, "not-found");
    if (data.uid === uid) fail("badRequest", {}, "invalid-argument");
    if (rep.exists) return { ok: true, hidden: !!data.hidden };
    const reports = Number(data.reports ?? 0) + 1;
    const hide = reports >= REPORTS_TO_HIDE && !data.hidden;
    t.set(repRef, { at: FieldValue.serverTimestamp() });
    t.update(ref, { reports, ...(hide ? { hidden: true } : {}) });
    if (hide) {
      if (cid) t.update(post, { comments: FieldValue.increment(-1) });
      t.create(db.collection("moderation").doc(), { uid: data.uid, name: data.name, tableId: "feed", text: data.text || "(resim)", category: "reported", ip: data.ip ?? null, strikes: 0, at: FieldValue.serverTimestamp(), status: "open" });
    }
    return { ok: true, hidden: hide || !!data.hidden };
  });
});

/** Hesap silinince oyuncunun bütün paylaşımları silinir (account.ts). Yorumları anonimleşmez, silinir. */
export async function deleteFeedOf(uid: string) {
  const mine = await posts().where("uid", "==", uid).get();
  for (const d of mine.docs) { await dropVideo(d.ref); await db.recursiveDelete(d.ref); }
  // Oyuncunun bütün videoları (paylaşıma bağlanamamış yüklemeler de)
  await getStorage().bucket().deleteFiles({ prefix: `feedVideos/${uid}/` }).catch(() => {});
  await slotRef(uid).delete().catch(() => {});
  // Başkalarının "profiline bakanlar" listesindeki ziyaretleri de silinir
  const seen = await db.collectionGroup("views").where("vid", "==", uid).get();
  for (let i = 0; i < seen.docs.length; i += 400) {
    const batch = db.batch();
    for (const d of seen.docs.slice(i, i + 400)) batch.delete(d.ref);
    await batch.commit();
  }
  const cs = await db.collectionGroup("comments").where("uid", "==", uid).get().catch(() => null);
  for (const c of cs?.docs ?? []) {
    if (c.ref.parent.parent?.parent.id !== "feedPosts") continue;
    await c.ref.parent.parent.update({ comments: FieldValue.increment(c.data().hidden ? 0 : -1) }).catch(() => {});
    await db.recursiveDelete(c.ref);
  }
  await db.collection("feedRate").doc(uid).delete().catch(() => {});
}

// ---- Profil fotoğrafı (akışta görünür) ----

/** Yüklenen fotoğraf: 256 × 256 JPEG data URL; en fazla bu kadar karakter. */
export const PHOTO_MAX = 80_000;
const FB_HOSTS = /^https:\/\/([a-z0-9-]+\.)*(facebook\.com|fbsbx\.com|fbcdn\.net)\//i;
const REPORTS_TO_REMOVE_PHOTO = 3;

/** Fotoğrafı kaydet ya da kaldır (photo: null). Şikâyetle kaldırılan oyuncu 24 saat yeni fotoğraf koyamaz. */
export const setProfilePhoto = onCall(async (req) => {
  const uid = uidOf(req);
  const raw = req.data?.photo;
  const ref = db.collection("users").doc(uid);
  if (raw === null || raw === undefined || raw === "") {
    await ref.set({ photo: FieldValue.delete(), photoAt: FieldValue.delete() }, { merge: true });
    return { ok: true };
  }
  const photo = String(raw);
  const okData = photo.length <= PHOTO_MAX && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo);
  const okFb = photo.length <= 1000 && FB_HOSTS.test(photo);
  if (!okData && !okFb) fail("badImage", {}, "invalid-argument");
  const u = await userOf(uid);
  if (Number(u.photoBlockedUntil ?? 0) > Date.now()) fail("photoBlocked", {}, "permission-denied");
  // Yeni fotoğrafta şikâyet sayacı sıfırlanır
  const old = await ref.collection("photoReports").get();
  const batch = db.batch();
  for (const d of old.docs) batch.delete(d.ref);
  batch.set(ref, { photo, photoAt: Date.now(), photoReports: 0 }, { merge: true });
  await batch.commit();
  return { ok: true };
});

/** Bir oyuncunun fotoğrafını şikâyet et: 3 farklı oyuncu şikâyet edince fotoğraf kaldırılır. */
export const reportPhoto = onCall(async (req) => {
  const uid = uidOf(req);
  await userOf(uid);
  const target = str(req.data?.uid);
  if (!target || target === uid) fail("badRequest", {}, "invalid-argument");
  const ref = db.collection("users").doc(target);
  const repRef = ref.collection("photoReports").doc(uid);
  return db.runTransaction(async (t) => {
    const [u, rep] = await Promise.all([t.get(ref), t.get(repRef)]);
    const data = u.data();
    if (!data?.photo) return { ok: true, removed: true };
    if (rep.exists) return { ok: true, removed: false };
    const n = Number(data.photoReports ?? 0) + 1;
    t.set(repRef, { at: FieldValue.serverTimestamp() });
    if (n >= REPORTS_TO_REMOVE_PHOTO) {
      t.update(ref, { photo: FieldValue.delete(), photoAt: FieldValue.delete(), photoReports: 0, photoBlockedUntil: Date.now() + DAY });
      t.create(db.collection("moderation").doc(), { uid: target, name: data.name ?? "?", tableId: "photo", text: "(profil fotoğrafı)", category: "reported", ip: null, strikes: 0, at: FieldValue.serverTimestamp(), status: "open" });
      return { ok: true, removed: true };
    }
    t.update(ref, { photoReports: n });
    return { ok: true, removed: false };
  });
});
