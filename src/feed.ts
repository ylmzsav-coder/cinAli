/**
 * Akış: oyuncuların paylaşımları (yazı, düello çağrısı, oyun anı), beğeniler ve yorumlar.
 *
 * Sunucu (Firebase) varsa akış herkese açıktır (functions/src/feed.ts); yoksa paylaşımlar yalnızca
 * bu cihazda tutulur. İkisi aynı arayüzden (feedApi) kullanılır. Sahte (bot) paylaşım yoktur.
 * Küfür ve bağlantı süzgeci sunucudaki sohbet süzgeciyle aynıdır.
 */
import { pickFavorite, type FavGame, type PlayCounts } from "./favorite";
import { containsLink, containsProfanity } from "../functions/src/profanity";
import { containsAdult } from "../functions/src/adult";
import { containsContact } from "../functions/src/contact";
import { loadDuelStats, loadStats, myRate } from "./stats";
import { t, uiLocale } from "./i18n";
import { canPostVideo, VIDEO_MIN_GAMES, VIDEO_MIN_RATE } from "./economy/tables";
import { deleteLocalVideo, pruneLocalVideos, putLocalVideo, type VideoDraft } from "./video";

export type PostKind = "text" | "duel" | "moment" | "personal";

/** Paylaşımı yapan oyuncunun paylaşım anındaki kimliği (kişisel bilgi yok: takma ad ve oyun bilgileri). */
export interface FeedAuthor {
  /** Sunucudaki oyuncu kimliği (oyun isteği için); cihazdaki paylaşımlarda yok. */
  uid?: string;
  name: string;
  photo: string | null;
  rate: number;
  played: number;
  won: number;
  /** En çok oynadığı oyun ("Word Okey", "Word 101"). */
  favorite: string | null;
}

export interface FeedVideo {
  poster: string;
  duration: number;
  /** Video yer açmak için kaldırıldı (kapak ve paylaşım kalır). */
  removed?: boolean;
}

/**
 * Paylaşım zamanı (Facebook'taki gibi): şimdi, 5 dk önce, 3 sa önce, 2 gün önce; bir haftadan eskiyse
 * tarih ("10 Aralık"), başka yıldansa yıl da ("20 Kasım 2024").
 */
export function timeLabel(at: number, now = Date.now(), locale = uiLocale()): string {
  const m = Math.floor((now - at) / 60000);
  if (m < 1) return t("feedNow");
  if (m < 60) return t("feedMinAgo", { n: m });
  const h = Math.floor(m / 60);
  if (h < 24) return t("feedHourAgo", { n: h });
  const d = Math.floor(h / 24);
  if (d < 7) return t("feedDayAgo", { n: d });
  const sameYear = new Date(at).getFullYear() === new Date(now).getFullYear();
  return new Date(at).toLocaleDateString(locale, { day: "numeric", month: "long", ...(sameYear ? {} : { year: "numeric" }) });
}

/** Tam tarih ("26 Aralık 2026"): akışta her paylaşımın yanında. */
export function fullDate(at: number, locale = uiLocale()): string {
  return new Date(at).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" });
}

/** Tam tarih ve saat ("17 Aralık 2026 12:01"): zamana dokununca görünür. */
export function fullTime(at: number, locale = uiLocale()): string {
  const d = new Date(at);
  return `${d.toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" })} ${d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}`;
}

/** Paylaşıma eklenen resim ya da video (ikisi birden olmaz). */
export interface FeedMedia {
  image?: string;
  video?: VideoDraft;
}

export interface FeedComment {
  id: string;
  author: FeedAuthor;
  text: string;
  at: number;
}

export interface FeedPost {
  id: string;
  kind: PostKind;
  author: FeedAuthor;
  text: string;
  /** Oyun anının ekran görüntüsü ya da eklenen resim (küçültülmüş JPEG). */
  image?: string;
  /** Kısa video (en çok 30 sn): kapak resmi ve süre; sunucuda dosya yolu, cihazda IndexedDB'de. */
  video?: FeedVideo;
  at: number;
  likes: number;
  liked: boolean;
  comments: FeedComment[];
  /** Toplam yorum (sunucuda yalnızca son yorumlar gelir). */
  commentCount?: number;
}

const KEY = "wordokey.feed";
/** Cihazda en çok bu kadar paylaşım tutulur (resimler yer kapladığı için). */
const MAX_POSTS = 30;
export const MAX_POST_TEXT = 280;
export const MAX_COMMENT_TEXT = 500; // kullanıcının isteği: 200 → 500

export const FEED_EVENT = "wordokey-feed";

export function loadFeed(): FeedPost[] {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as FeedPost[]) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function saveFeed(list: FeedPost[]): boolean {
  // Depolama dolarsa en eski paylaşımlar atılarak yeniden denenir
  let l = list.slice(0, MAX_POSTS);
  while (l.length) {
    try {
      localStorage.setItem(KEY, JSON.stringify(l));
      if (list.length > l.length || list.some((p) => p.video)) void pruneLocalVideos(new Set(l.filter((p) => p.video).map((p) => p.id)));
      window.dispatchEvent(new CustomEvent(FEED_EVENT));
      return true;
    } catch {
      l = l.slice(0, -1);
    }
  }
  return false;
}

/** Akıştaki oyun kodları ("en çok oynadığı oyun"); sunucu da yalnızca bunları kabul eder. */
export type { FavGame } from "./favorite";

/** En çok oynanan oyun (bu cihazın sayılarıyla; hesap src/favorite.ts). */
export function favoriteGame(): FavGame | null {
  return pickFavorite(myPlayCounts());
}

/** Bu cihazdaki oyun sayıları. */
export function myPlayCounts(): PlayCounts {
  const s = loadStats();
  return { tables: s.gamesPlayed, w101: loadDuelStats().played, uzay: s.byGame?.uzay ?? 0, cifte: s.byGame?.cifte ?? 0, pisti: s.byGame?.pisti ?? 0, tavla: s.byGame?.tavla ?? 0, numokey: (s.byGame?.okeyn ?? 0) + (s.byGame?.okey101 ?? 0), batak: s.byGame?.batak ?? 0 };
}

/** Oyun kodunun görünen adı (eski cihaz kayıtlarında ad doğrudan yazılıydı). */
export function favoriteLabel(f: string | null | undefined): string | null {
  if (!f) return null;
  return f === "okey" ? "Word Okey" : f === "w101" ? "Word 101" : f === "uzay" ? t("spaceTitle") : f === "cifte" ? t("ciftetelliButton") : f === "pisti" ? t("pistiTitle") : f === "tavla" ? t("tavlaTitle") : f === "numokey" ? t("okTitle") : f === "batak" ? t("batakTitle") : f;
}

export function myAuthor(name: string, photo: string | null): FeedAuthor {
  const r = myRate();
  return { name, photo, rate: r.rate, played: r.played, won: r.won, favorite: favoriteGame() };
}

export type CheckResult = "ok" | "empty" | "long" | "profane" | "link" | "contact" | "adult";

/** Yazının paylaşılabilir olup olmadığı (boş, uzun, küfür, bağlantı, iletişim bilgisi). */
export function checkText(text: string, max: number, allowEmpty = false): CheckResult {
  const s = text.trim();
  if (!s) return allowEmpty ? "ok" : "empty";
  if (s.length > max) return "long";
  // Telefon numarası, sosyal medya / mesajlaşma hesabı ve e-posta paylaşılamaz (küfür süzgecinden önce:
  // rakamlar küfür sanılabilir, doğru uyarı görünsün)
  if (containsContact(s)) return "contact";
  if (containsProfanity(s, ["tr", "en"])) return "profane";
  if (containsLink(s)) return "link";
  if (containsAdult(s)) return "adult";
  return "ok";
}

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export function addPost(kind: PostKind, author: FeedAuthor, text: string, image?: string, video?: FeedVideo, id = newId()): FeedPost | null {
  const post: FeedPost = { id, kind, author, text: text.trim(), image, video, at: Date.now(), likes: 0, liked: false, comments: [] };
  return saveFeed([post, ...loadFeed()]) ? post : null;
}

/** Paylaşımı siler; gerçekten silindiyse true (bazı telefonlarda büyük kayıt yerinde yazılamaz: önce eskisi kaldırılır). */
export function deletePost(id: string): boolean {
  const list = loadFeed();
  if (!list.some((p) => p.id === id)) return true;
  const rest = list.filter((p) => p.id !== id);
  if (!saveFeed(rest)) {
    try {
      localStorage.removeItem(KEY);
      localStorage.setItem(KEY, JSON.stringify(rest));
      window.dispatchEvent(new CustomEvent(FEED_EVENT));
    } catch {
      // Hiç yazılamadıysa eski liste geri konur (paylaşımlar kaybolmasın)
      try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* yer yok */ }
    }
  }
  void deleteLocalVideo(id);
  return !loadFeed().some((p) => p.id === id);
}

export function toggleLike(id: string) {
  saveFeed(loadFeed().map((p) => (p.id === id ? { ...p, liked: !p.liked, likes: Math.max(0, p.likes + (p.liked ? -1 : 1)) } : p)));
}

export function addComment(id: string, author: FeedAuthor, text: string) {
  const c: FeedComment = { id: newId(), author, text: text.trim(), at: Date.now() };
  saveFeed(loadFeed().map((p) => (p.id === id ? { ...p, comments: [...p.comments, c] } : p)));
}

export function deleteComment(postId: string, commentId: string) {
  saveFeed(loadFeed().map((p) => (p.id === postId ? { ...p, comments: p.comments.filter((c) => c.id !== commentId) } : p)));
}

/**
 * Resmin en uzun kenarını en çok 1080 px'e küçültüp JPEG'e çevirir (cihazda az yer kaplasın; kullanıcının
 * isteğiyle 720 → 1080: tam ekranda büyütünce daha net). Depolama dolarsa en eski paylaşımlar silinir (saveFeed).
 */
export function shrinkImage(src: string, max = 1080): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      const g = c.getContext("2d");
      if (!g) return reject(new Error("canvas"));
      g.fillStyle = "#0f5132";
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL("image/jpeg", 0.72));
    };
    img.onerror = reject;
    img.src = src;
  });
}

/** Ekrandaki bir öğenin (ör. oyun sonu penceresi) görüntüsünü alır. */
export async function captureElement(el: HTMLElement): Promise<string | null> {
  // Pencere ekrana sığsın diye küçültülmüşse (zoom) görüntü alınırken kaldırılır: yoksa resim boşluklu ve küçük çıkar
  const zoom = el.style.zoom, maxH = el.style.maxHeight;
  try {
    el.style.zoom = ""; el.style.maxHeight = "none";
    const { toJpeg } = await import("html-to-image");
    const shot = await toJpeg(el, { quality: 0.85, pixelRatio: 2, backgroundColor: "#0f5132", cacheBust: true,
      width: el.offsetWidth, height: el.scrollHeight,
      filter: (n) => !(n instanceof HTMLElement && n.classList.contains("no-shot")) });
    return await shrinkImage(shot);
  } catch {
    return null;
  } finally {
    el.style.zoom = zoom; el.style.maxHeight = maxH;
  }
}

// ---- Ortak arayüz: sunucu varsa herkese açık akış, yoksa bu cihaz ----

export interface FeedPage { list: FeedPost[]; more: boolean; next: number; /** Oyuncu sayfasında: onu ekleyenler (takipçi) ve kendi listesindekiler (takip) */ followers?: number; following?: number; /** Oyuncu sayfasında: onu takip ediyor muyum */ iFollow?: boolean; /** Kendi sayfamda: profilime toplam bakış */ views?: number; /** Oyuncu sayfasında: masalardan kazandığı toplam çip */ chipsWon?: number }

/** Akışın ne gösterdiği: genel akış, kendi paylaşımlarım ya da bir oyuncunun sayfası. */
export type FeedScope = { kind: "all" } | { kind: "mine" } | { kind: "player"; uid: string };

export type FollowKind = "followers" | "following";

export interface FeedApi {
  list(scope: FeedScope, before?: number): Promise<FeedPage>;
  post(kind: PostKind, author: FeedAuthor, text: string, media?: FeedMedia, onUpload?: (pct: number) => void): Promise<void>;
  /** Videonun oynatılabilir adresi (cihazda blob, sunucuda indirme adresi); yoksa null. */
  videoUrl(p: FeedPost): Promise<string | null>;
  like(id: string, on: boolean): Promise<void>;
  comment(id: string, author: FeedAuthor, text: string): Promise<void>;
  remove(id: string): Promise<void>;
  removeComment(id: string, cid: string): Promise<void>;
  report(id: string, cid?: string): Promise<void>;
  /** Takipçi (onu ekleyenler) ya da takip (kendi arkadaş listesi) listesi */
  follows(uid: string, kind: FollowKind, after?: string | null): Promise<{ list: FeedAuthor[]; next: string | null }>;
  /** Oyuncuyu takip et / takibi bırak (takip edilene "… seni takip etmeye başladı" bildirimi gider) */
  follow(uid: string, on: boolean): Promise<void>;
}

const VIDEO_DAY_KEY = "wordokey.feedVideoAt";

/** Cihazdaki akış (sunucu yokken): bütün paylaşımlar bu oyuncunundur. */
export const localFeed: FeedApi = {
  async list(scope) {
    const all = loadFeed();
    const list = scope.kind === "player" ? all.filter((p) => p.author.uid === scope.uid) : scope.kind === "mine" ? all.filter((p) => !p.author.uid) : all;
    return { list, more: false, next: 0 };
  },
  async post(kind, author, text, media) {
    const v = media?.video;
    if (v) {
      // Cihazda da sunucudaki kurallar: yalnızca Sosyete seviyesi, günde 1 video
      if (!canPostVideo(author.won, author.played)) throw Object.assign(new Error("videoSosyeteOnly"), { code: "videoSosyeteOnly", params: { need: VIDEO_MIN_RATE, games: VIDEO_MIN_GAMES, rate: author.rate, played: author.played } });
      const last = Number(localStorage.getItem(VIDEO_DAY_KEY) ?? 0);
      if (Date.now() - last < 24 * 3600_000) throw Object.assign(new Error("videoDailyLimit"), { code: "videoDailyLimit", params: { n: 1 } });
      const id = newId();
      try { await putLocalVideo(id, v.file); } catch { throw new Error("full"); }
      if (!addPost(kind, author, text, undefined, { poster: v.poster, duration: v.duration }, id)) { void deleteLocalVideo(id); throw new Error("full"); }
      localStorage.setItem(VIDEO_DAY_KEY, String(Date.now()));
      return;
    }
    if (!addPost(kind, author, text, media?.image)) throw new Error("full");
  },
  async videoUrl(p) {
    const { getLocalVideo } = await import("./video");
    const b = await getLocalVideo(p.id);
    return b ? URL.createObjectURL(b) : null;
  },
  async like(id, on) {
    const p = loadFeed().find((x) => x.id === id);
    if (p && p.liked !== on) toggleLike(id);
  },
  async comment(id, author, text) { addComment(id, author, text); },
  async remove(id) { if (!deletePost(id)) throw new Error("deleteFailed"); },
  async removeComment(id, cid) { deleteComment(id, cid); },
  async report() { /* cihazda başka oyuncu yok */ },
  async follows() { return { list: [], next: null }; /* arkadaş listesi çevrimiçi */ },
  async follow() { throw new Error("offline"); /* takip çevrimiçi */ },
};
