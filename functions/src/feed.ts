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
 *  - Seviye ve oyun sayıları sunucudaki kayıttan alınır (istemci yazamaz). Profil fotoğrafı
 *    sunucuya gönderilmez (cihazda kalır); akışta baş harf görünür.
 */
import { FieldValue, Timestamp, type DocumentReference } from "firebase-admin/firestore";
import { onCall } from "firebase-functions/v2/https";
import { LANGS } from "../../src/game/lang";
import { ratePercent } from "../../src/economy/tables";
import { db, fail, uidOf } from "./common";
import { containsInsult, containsLink, containsProfanity } from "./profanity";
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
const KINDS = ["text", "duel", "moment"] as const;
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

function authorOf(d: Record<string, unknown>) {
  return {
    uid: d.uid as string,
    name: (d.name as string) || "?",
    photo: null,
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
  const [snap, admin] = await Promise.all([q.limit(PAGE).get(), isAdmin(uid, req)]);
  const loaded = await Promise.all(snap.docs.map(async (d) => {
    const [liked, cs] = await Promise.all([
      d.ref.collection("likes").doc(uid).get(),
      d.ref.collection("comments").where("hidden", "==", false).orderBy("at", "desc").limit(COMMENTS_SHOWN).get(),
    ]);
    return { d, liked, cs };
  }));
  const hide = await hiddenUids(uid, loaded.flatMap(({ d, cs }) => [d.data().uid as string, ...cs.docs.map((c) => c.data().uid as string)]));
  const list = loaded.filter(({ d }) => !hide.has(d.data().uid as string)).map(({ d, liked, cs }) => {
    const p = d.data();
    return {
      id: d.id,
      kind: p.kind as string,
      author: authorOf(p),
      text: (p.text as string) ?? "",
      image: (p.image as string | null) ?? undefined,
      at: ms(p.at),
      likes: Number(p.likes ?? 0),
      liked: liked.exists,
      commentCount: Number(p.comments ?? 0),
      comments: cs.docs.filter((c) => !hide.has(c.data().uid as string)).reverse().map((c) => {
        const x = c.data();
        return { id: c.id, author: authorOf(x), text: x.text as string, at: ms(x.at) };
      }),
    };
  });
  return { list, admin, more: snap.size === PAGE, next: snap.size ? ms(snap.docs[snap.size - 1].data().at) : 0 };
});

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
  if (!text && !image) fail("badRequest", {}, "invalid-argument");
  const fav = str(req.data?.favorite, 20);
  const user = await userOf(uid);
  const ip = req.rawRequest?.ip ?? null;
  await checkText(uid, user, text, str(req.data?.uiLang, 5), ip, "feed");
  const played = Number(user.gamesPlayed ?? 0), won = Number(user.gamesWon ?? 0);
  return db.runTransaction(async (t) => {
    await takeRate(t, uid, "post");
    const ref = posts().doc();
    t.create(ref, {
      uid, name: (user.name as string) || "?", kind, text, image,
      rate: ratePercent(won, played), played, won, favorite: FAVORITES.includes(fav) ? fav : null,
      at: FieldValue.serverTimestamp(), hidden: false, reports: 0, likes: 0, comments: 0, ip,
    });
    return { ok: true, id: ref.id };
  });
});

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
  const cs = await db.collectionGroup("comments").where("uid", "==", uid).get().catch(() => null);
  for (const c of cs?.docs ?? []) {
    if (c.ref.parent.parent?.parent.id !== "feedPosts") continue;
    await c.ref.parent.parent.update({ comments: FieldValue.increment(c.data().hidden ? 0 : -1) }).catch(() => {});
    await db.recursiveDelete(c.ref);
  }
  await db.collection("feedRate").doc(uid).delete().catch(() => {});
}
