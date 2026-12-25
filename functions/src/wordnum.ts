/**
 * Kelimelerin Kök Değeri sayfası: beğeni ve herkese açık yorumlar.
 *
 *  - Beğeni: oyuncu başına bir kez (wordnumLikes/{uid}); toplam meta/wordnum.likes.
 *  - Yorum: 1-1000 karakter, bağlantı yok; küfür, hakaret ve yasa dışı içerik filtresi
 *    (Türkçe + gönderenin arayüz dili). Küfürlü/yasaklı yorum HİÇ yayımlanmaz.
 *    Hız sınırı: en az 30 sn arayla, günde en fazla 5 yorum. Sohbet yasağı olan yazamaz.
 *  - Şikâyet: 3 farklı oyuncu şikâyet edince yorum gizlenir ve denetime düşer.
 *  - Yönetici yorumu silebilir (gizler).
 *  - topic: "ev" / "oto" kartlarının beğeni ve yorumları ayrı tutulur (wordnumComments_ev, meta/wordnum_ev …).
 * İstemci koleksiyonları doğrudan okuyamaz; her şey bu fonksiyonlardan geçer.
 */
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { onCall } from "firebase-functions/v2/https";
import { LANGS } from "../../src/game/lang";
import { db, fail, uidOf } from "./common";
import { containsInsult, containsLink, containsProfanity } from "./profanity";
import { containsContact } from "./contact";
import { illegalCategory } from "./illegal";
import { assertActive, isAdmin } from "./admin";

export const WORDNUM_COMMENT_MAX = 1000; // kullanıcının isteği: 200 → 1.000
const MIN_GAP_MS = 30_000;
const PER_DAY = 5;
const LIST_SIZE = 50;
const REPORTS_TO_HIDE = 3;
const DAY = 24 * 60 * 60_000;

/** Konu: "" = sayfanın kendisi; "ev", "oto", "su", "et" = Biliyor muydunuz? kartları, "uzay" = Uzay 7'lisi tablosu; Biliyor muydunuz? kartları (her kartın beğeni ve yorumları ayrı). */
export const WORDNUM_TOPICS = ["", "ev", "oto", "su", "et", "uzay"] as const;
/** Kelimelerin Gücü kartları web'den gelir (public/power/cards.json): konu "guc_<id>", id küçük harf/rakam/tire. */
const POWER_TOPIC = /^guc_[a-z0-9-]{1,32}$/;
function topicOf(data: unknown): string {
  const v = String((data as { topic?: unknown } | undefined)?.topic ?? "");
  if (!(WORDNUM_TOPICS as readonly string[]).includes(v) && !POWER_TOPIC.test(v)) fail("badRequest", {}, "invalid-argument");
  return v ? "_" + v : "";
}
const metaRef = (k: string) => db.collection("meta").doc("wordnum" + k);
const comments = (k: string) => db.collection("wordnumComments" + k);
const likeRefOf = (uid: string, k: string) => db.collection("wordnumLikes").doc(uid + k);

async function userOf(uid: string) {
  const u = (await db.collection("users").doc(uid).get()).data() ?? {};
  assertActive(u);
  return u;
}

/** Beğen / beğeniyi geri al. Döner: toplam beğeni ve oyuncunun beğenip beğenmediği. */
export const wordNumLike = onCall(async (req) => {
  const uid = uidOf(req);
  const on = req.data?.on !== false;
  const k = topicOf(req.data);
  await userOf(uid);
  const likeRef = likeRefOf(uid, k);
  return db.runTransaction(async (t) => {
    const [l, m] = await Promise.all([t.get(likeRef), t.get(metaRef(k))]);
    let likes = (m.data()?.likes as number | undefined) ?? 0;
    if (on && !l.exists) {
      t.set(likeRef, { at: FieldValue.serverTimestamp() });
      likes += 1;
    } else if (!on && l.exists) {
      t.delete(likeRef);
      likes = Math.max(0, likes - 1);
    }
    t.set(metaRef(k), { likes }, { merge: true });
    return { likes, liked: on };
  });
});

/** Sayfa bilgisi: toplam beğeni, beğendim mi, son yorumlar (gizlenenler hariç). */
export const wordNumFeed = onCall(async (req) => {
  const uid = uidOf(req);
  const k = topicOf(req.data);
  const [m, l, snap, admin] = await Promise.all([
    metaRef(k).get(),
    likeRefOf(uid, k).get(),
    comments(k).where("hidden", "==", false).orderBy("at", "desc").limit(LIST_SIZE).get(),
    isAdmin(uid, req),
  ]);
  const data = m.data() ?? {};
  return {
    likes: (data.likes as number | undefined) ?? 0,
    comments: (data.comments as number | undefined) ?? 0,
    liked: l.exists,
    admin,
    list: snap.docs.map((d) => {
      const c = d.data();
      return { id: d.id, name: c.name as string, text: c.text as string, at: (c.at as Timestamp | undefined)?.toMillis() ?? Date.now(), mine: c.uid === uid };
    }),
  };
});

/** Yorum gönder. Küfürlü / hakaretli / yasaklı yorum yayımlanmaz. */
export const wordNumComment = onCall(async (req) => {
  const uid = uidOf(req);
  const text = String(req.data?.text ?? "").replace(/\s+/g, " ").trim();
  const uiLang = String(req.data?.uiLang ?? "");
  const k = topicOf(req.data);
  if (!text) fail("badRequest", {}, "invalid-argument");
  if ([...text].length > WORDNUM_COMMENT_MAX) fail("textTooLong", { n: WORDNUM_COMMENT_MAX }, "invalid-argument");
  const user = await userOf(uid);
  // 18 yaşından küçükler yorum yazamaz (Akış'taki gibi; kullanıcının kararı, 25.12.2026)
  if (user.adult === false) fail("commentAdultOnly", {}, "permission-denied");
  const bannedUntil = (user.chatBannedUntil as number | undefined) ?? 0;
  if (bannedUntil > Date.now()) fail("chatBanned", { h: Math.max(1, Math.ceil((bannedUntil - Date.now()) / 3_600_000)) }, "permission-denied");
  const langs = ["tr", ...(uiLang in LANGS && uiLang !== "tr" ? [uiLang] : [])];
  if (containsLink(text)) fail("noLinks", {}, "invalid-argument");
  if (containsContact(text)) fail("noContact", {}, "invalid-argument");
  const category = illegalCategory(text);
  if (category) {
    await db.collection("moderation").add({ uid, name: (user.name as string) || "?", tableId: "wordnum" + k, text, category, ip: req.rawRequest?.ip ?? null, strikes: 0, at: FieldValue.serverTimestamp(), status: "open" });
    fail("illegalContent", {}, "permission-denied");
  }
  if (containsProfanity(text, langs) || containsInsult(text, langs)) fail("commentBlocked", {}, "invalid-argument");

  const rateRef = db.collection("wordnumRate").doc(uid);
  return db.runTransaction(async (t) => {
    const now = Date.now();
    const r = (await t.get(rateRef)).data() ?? { last: 0, dayStart: now, count: 0 };
    if (now - (r.last as number) < MIN_GAP_MS) fail("tooFast", {}, "resource-exhausted");
    let { dayStart, count } = r as { dayStart: number; count: number };
    if (now - dayStart > DAY) { dayStart = now; count = 0; }
    if (count >= PER_DAY) fail("commentDailyLimit", { n: PER_DAY }, "resource-exhausted");
    t.set(rateRef, { last: now, dayStart, count: count + 1 });
    const ref = comments(k).doc();
    t.create(ref, { uid, name: (user.name as string) || "?", text, at: FieldValue.serverTimestamp(), hidden: false, reports: 0, ip: req.rawRequest?.ip ?? null });
    t.set(metaRef(k), { comments: FieldValue.increment(1) }, { merge: true });
    return { ok: true, id: ref.id };
  });
});

/** Yorumu şikâyet et: 3 farklı oyuncu şikâyet edince yorum gizlenir ve denetime düşer. */
export const wordNumReport = onCall(async (req) => {
  const uid = uidOf(req);
  const id = String(req.data?.id ?? "");
  const k = topicOf(req.data);
  if (!id) fail("badRequest", {}, "invalid-argument");
  await userOf(uid);
  const ref = comments(k).doc(id);
  const repRef = ref.collection("reports").doc(uid);
  return db.runTransaction(async (t) => {
    const [c, rep] = await Promise.all([t.get(ref), t.get(repRef)]);
    const data = c.data();
    if (!data) fail("badRequest", {}, "not-found");
    if (data.uid === uid) fail("badRequest", {}, "invalid-argument");
    if (rep.exists) return { ok: true, hidden: !!data.hidden };
    const reports = ((data.reports as number | undefined) ?? 0) + 1;
    const hide = reports >= REPORTS_TO_HIDE;
    t.set(repRef, { at: FieldValue.serverTimestamp() });
    t.update(ref, { reports, ...(hide && !data.hidden ? { hidden: true } : {}) });
    if (hide && !data.hidden) {
      t.set(metaRef(k), { comments: FieldValue.increment(-1) }, { merge: true });
      t.create(db.collection("moderation").doc(), { uid: data.uid, name: data.name, tableId: "wordnum" + k, text: data.text, category: "reported", ip: data.ip ?? null, strikes: 0, at: FieldValue.serverTimestamp(), status: "open" });
    }
    return { ok: true, hidden: hide };
  });
});

/** Yönetici: yorumu kaldır (gizler; kayıt denetim için saklanır). */
export const wordNumDelete = onCall(async (req) => {
  const uid = uidOf(req);
  if (!(await isAdmin(uid, req))) fail("adminOnly", { uid }, "permission-denied");
  const k = topicOf(req.data);
  const ref = comments(k).doc(String(req.data?.id ?? "x"));
  return db.runTransaction(async (t) => {
    const c = (await t.get(ref)).data();
    if (!c) fail("badRequest", {}, "not-found");
    if (!c.hidden) {
      t.update(ref, { hidden: true, removedBy: uid });
      t.set(metaRef(k), { comments: FieldValue.increment(-1) }, { merge: true });
    }
    return { ok: true };
  });
});
