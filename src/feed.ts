/**
 * Akış: oyuncuların paylaşımları (yazı, düello çağrısı, oyun anı), beğeniler ve yorumlar.
 *
 * Sunucu (Firebase) ayarları girilene kadar akış yalnızca bu cihazda tutulur; sunucu
 * açıldığında aynı kayıt biçimi herkese açık akışa taşınır. Sahte (bot) paylaşım yoktur.
 * Küfür ve bağlantı süzgeci sunucudaki sohbet süzgeciyle aynıdır.
 */
import { containsLink, containsProfanity } from "../functions/src/profanity";
import { loadDuelStats, loadStats, myRate } from "./stats";
import { t } from "./i18n";

export type PostKind = "text" | "duel" | "moment";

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
  at: number;
  likes: number;
  liked: boolean;
  comments: FeedComment[];
}

const KEY = "wordokey.feed";
/** Cihazda en çok bu kadar paylaşım tutulur (resimler yer kapladığı için). */
const MAX_POSTS = 30;
export const MAX_POST_TEXT = 280;
export const MAX_COMMENT_TEXT = 200;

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
      window.dispatchEvent(new CustomEvent(FEED_EVENT));
      return true;
    } catch {
      l = l.slice(0, -1);
    }
  }
  return false;
}

/**
 * En çok oynanan oyun: Word Okey masaları, Word 101, Uzay ya da Çiftetelli.
 * Uzay ve Çiftetelli de masa istatistiğine sayıldığı için Word Okey sayısından düşülür.
 * Eşitlikte listede önce gelen seçilir.
 */
export function favoriteGame(): string | null {
  const s = loadStats();
  const uzay = s.byGame?.uzay ?? 0;
  const cifte = s.byGame?.cifte ?? 0;
  const counts: [string, number][] = [
    ["Word Okey", Math.max(0, s.gamesPlayed - uzay - cifte)],
    ["Word 101", loadDuelStats().played],
    [t("spaceTitle"), uzay],
    [t("ciftetelliButton"), cifte],
  ];
  const best = counts.reduce((a, b) => (b[1] > a[1] ? b : a));
  return best[1] > 0 ? best[0] : null;
}

export function myAuthor(name: string, photo: string | null): FeedAuthor {
  const r = myRate();
  return { name, photo, rate: r.rate, played: r.played, won: r.won, favorite: favoriteGame() };
}

export type CheckResult = "ok" | "empty" | "long" | "profane" | "link";

/** Yazının paylaşılabilir olup olmadığı (boş, uzun, küfür, bağlantı). */
export function checkText(text: string, max: number, allowEmpty = false): CheckResult {
  const s = text.trim();
  if (!s) return allowEmpty ? "ok" : "empty";
  if (s.length > max) return "long";
  if (containsProfanity(s, ["tr", "en"])) return "profane";
  if (containsLink(s)) return "link";
  return "ok";
}

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export function addPost(kind: PostKind, author: FeedAuthor, text: string, image?: string): FeedPost | null {
  const post: FeedPost = { id: newId(), kind, author, text: text.trim(), image, at: Date.now(), likes: 0, liked: false, comments: [] };
  return saveFeed([post, ...loadFeed()]) ? post : null;
}

export function deletePost(id: string) {
  saveFeed(loadFeed().filter((p) => p.id !== id));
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

/** Resmi en çok 720 px genişliğe küçültüp JPEG'e çevirir (cihazda az yer kaplasın). */
export function shrinkImage(src: string, max = 720): Promise<string> {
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
  try {
    const { toJpeg } = await import("html-to-image");
    const shot = await toJpeg(el, { quality: 0.8, pixelRatio: 1, backgroundColor: "#0f5132", cacheBust: true,
      filter: (n) => !(n instanceof HTMLElement && n.classList.contains("no-shot")) });
    return await shrinkImage(shot);
  } catch {
    return null;
  }
}
