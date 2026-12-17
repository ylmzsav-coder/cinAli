/**
 * Akış: oyuncuların herkese açık paylaşımları (yazı, düello çağrısı, oyun anı), beğeniler ve yorumlar.
 *
 * Firestore (istemci doğrudan okuyamaz/yazamaz; her şey bu fonksiyonlardan geçer):
 *  feedPosts/{id}                       { uid, name, kind, text, image, rate, played, won, favorite, at, hidden, reports, likes, comments, ip }
 *  feedPosts/{id}/likes/{uid}           { at }
 *  feedPosts/{id}/comments/{cid}        { uid, name, rate, text, at, hidden, reports, ip }
 *  feedPosts/{id}/reports/{uid}         { at }                 (paylaşım şikâyeti)
 *  feedPosts/{id}/comments/{cid}/reports/{uid}                 (yorum şikâyeti)
 *  feedRate/{uid}                       { post: {last, dayStart, count}, comment: {…} }
 *
 * Kurallar:
 *  - Yazı en fazla 280, yorum 200 karakter; bağlantı yok; küfür, hakaret ve yasa dışı içerik
 *    filtresi (Türkçe + gönderenin arayüz dili). Takılan yazı HİÇ yayımlanmaz.
 *  - Resim (oyun anının ekran görüntüsü): yalnızca JPEG/PNG data URL, en fazla 300 KB.
 *  - Hız sınırı: paylaşım en az 60 sn arayla ve günde en fazla 10; yorum 15 sn arayla, günde 60.
 *  - Sohbet yasağı ya da hesap yasağı olan paylaşım/yorum yapamaz.
 *  - Şikâyet: 3 farklı oyuncu şikâyet edince paylaşım/yorum gizlenir ve denetime (moderation) düşer.
 *  - Engellenen (iki yönde) oyuncunun paylaşımları ve yorumları görünmez; ona yorum yapılamaz.
 *  - Silme: paylaşımı sahibi ya da yönetici; yorumu yazanı, paylaşımın sahibi ya da yönetici siler.
 *  - Seviye ve oyun sayıları sunucudaki kayıttan alınır (istemci yazamaz).
 *  - Profil fotoğrafı (users/{uid}.photo, setProfilePhoto): oyuncu "Profil fotoğrafını göster"i
 *    açık tuttuğu sürece akışta görünür; 3 farklı oyuncu şikâyet edince kaldırılır ve denetime düşer.
 */
import { FieldValue, Timestamp, type DocumentReference } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { onCall } from "firebase-functions/v2/https";
import { LANGS } from "../../src/game/lang";
import { ratePercent } from "../../src/economy/tables";
import { db, fail, uidOf } from "./common";
import { containsInsult, containsLink, containsProfanity } from "./profanity";
import { containsAdult } from "./adult";
import { illegalCategory } from "./illegal";
import { isAdmin } from "./admin";
import { blockRef } from "./blocks";

export const FEED_POST_MAX = 280;
export const FEED_COMMENT_MAX = 200;
export const FEED_IMAGE_MAX = 300_000;
const PAGE = 15;
const COMMENTS_SHOWN = 30;
const REPORTS_TO_HIDE = 3;
const DAY = 24 * 60 * 60_000;
const LIMITS = { post: { gap: 60_000, perDay: 10 }, comment: { gap: 15_000, perDay: 60 } } as const;
const KINDS = ["text", "duel", "moment", "personal"] as const;
/** "En çok oynadığı oyun": istemcinin gönderebileceği oyun kodları (her oyuncu kendi dilinde görür). */
const FAVORITES = ["okey", "w101", "uzay", "cifte"];

const posts = () => db.collection("feedPosts");
const postRef = (id: string) => posts().doc(id || "x");
const str = (v: unknown, max = 128) => (typeof v === "string" ? v.slice(0, max) : "");
const clean = (v: unknown) => String(v ?? "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
const ms = (v: unknown) => (v as Timestamp | undefined)?.toMillis?.() ?? Date.now();

async function userOf(uid: string) {
  const u = (await db.collection("users").doc(uid).get()).data() ?? {};
  if (u.banned) fail("accountBanned", {}, "permission-denied");
  return u;
}

/** Yazıyı denetler: bağlantı, yasa dışı içerik (denetime kaydedilir), küfür/hakaret. */
async function checkText(uid: string, user: Record<string, unknown>, text: string, uiLang: string, ip: string | null, where: string) {
  const bannedUntil = (user.chatBannedUntil as number | undefined) ?? 0;
  if (bannedUntil > Date.now()) fail("chatBanned", { h: Math.max(1, Math.ceil((bannedUntil - Date.now()) / 3_600_000)) }, "permission-denied");
  if (!text) return;
  const langs = ["tr", ...(uiLang in LANGS && uiLang !== "tr" ? [uiLang] : [])];
  if (containsLink(text)) fail("noLinks", {}, "invalid-argument");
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
async function takeRate(t: FirebaseFirestore.Transaction, uid: string, kind: keyof typeof LIMITS) {
  const ref = db.collection("feedRate").doc(uid);
  const now = Date.now();
  const all = (await t.get(ref)).data() ?? {};
  const r = (all[kind] as { last: number; dayStart: number; count: number } | undefined) ?? { last: 0, dayStart: now, count: 0 };
  if (now - r.last < LIMITS[kind].gap) fail("tooFast", {}, "resource-exhausted");
  let { dayStart, count } = r;
  if (now - dayStart > DAY) { dayStart = now; count = 0; }
  if (count >= LIMITS[kind].perDay) fail(kind === "post" ? "feedDailyLimit" : "commentDailyLimit", { n: LIMITS[kind].perDay }, "resource-exhausted");
  t.set(ref, { [kind]: { last: now, dayStart, count: count + 1 } }, { merge: true });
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
  const [snap, admin, follow] = await Promise.all([
    q.limit(PAGE).get(),
    isAdmin(uid, req),
    only && !before ? followCounts(only) : Promise.resolve(undefined),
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
      video: (p.video as { path: string; poster: string; duration: number } | null) ?? undefined,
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
  return { list, admin, ...follow, more: snap.size === PAGE, next: snap.size ? ms(snap.docs[snap.size - 1].data().at) : 0 };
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
  const snap = kind === "following"
    ? await db.collection("users").doc(uid).collection("friends").select().limit(FOLLOW_LIST_MAX).get()
    : await db.collectionGroup("friends").where("fid", "==", uid).select().limit(FOLLOW_LIST_MAX).get();
  const ids = [...new Set(snap.docs.map((d) => (kind === "following" ? d.id : d.ref.parent.parent?.id ?? "")).filter(Boolean))];
  if (!ids.length) return { list: [] };
  const [hide, docs] = await Promise.all([hiddenUids(me, ids), db.getAll(...ids.map((id) => db.collection("users").doc(id)))]);
  const list = docs.filter((d) => d.exists && !hide.has(d.id)).map((d) => {
    const u = d.data() ?? {};
    const played = Number(u.gamesPlayed ?? 0), won = Number(u.gamesWon ?? 0);
    return { uid: d.id, name: (u.name as string) || "?", photo: (u.photo as string | undefined) ?? null, rate: ratePercent(won, played), played, won, favorite: null };
  });
  list.sort((a, b) => a.name.localeCompare(b.name, "tr"));
  return { list };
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
  return db.runTransaction(async (t) => {
    await takeRate(t, uid, "post");
    const ref = posts().doc();
    t.create(ref, {
      uid, name: (user.name as string) || "?", kind, text, image, video,
      rate: ratePercent(won, played), played, won, favorite: FAVORITES.includes(fav) ? fav : null,
      at: FieldValue.serverTimestamp(), hidden: false, reports: 0, likes: 0, comments: 0, ip,
    });
    return { ok: true, id: ref.id };
  });
});

// ---- Kısa video (Firebase Storage: feedVideos/{uid}/{ad}) ----
export const VIDEO_MAX_BYTES = 20 * 1024 * 1024;
export const VIDEO_MAX_SEC = 30;
const VIDEO_POSTER_MAX = 80_000;

/**
 * Paylaşıma eklenen video: yol oyuncunun kendi klasöründe olmalı, dosya Storage'da bulunmalı
 * (en çok 20 MB, video türü), süre en çok 30 sn, kapak resmi küçük bir JPEG. Uygunsuz içerik
 * denetimi cihazda yapılır; şikâyet (3 kişi) paylaşımı gizler.
 */
async function checkVideo(uid: string, raw: unknown): Promise<{ path: string; poster: string; duration: number } | null> {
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
  return { path, poster, duration: Math.round(duration * 10) / 10 };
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
  await db.recursiveDelete(ref);
  if (p.video?.path) await deleteVideoFile(p.video.path as string);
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
  for (const d of mine.docs) await db.recursiveDelete(d.ref);
  // Oyuncunun bütün videoları (paylaşıma bağlanamamış yüklemeler de)
  await getStorage().bucket().deleteFiles({ prefix: `feedVideos/${uid}/` }).catch(() => {});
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
