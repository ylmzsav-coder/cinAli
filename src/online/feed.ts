/** Herkese açık akış (sunucu çağrıları: functions/src/feed.ts). */
import { uiLang } from "../i18n";
import { call, currentUser } from "./cloud";
import type { FeedApi, FeedAuthor, FeedPage } from "../feed";

export const cloudFeed: FeedApi = {
  async list(scope, before) {
    const uid = scope.kind === "player" ? scope.uid : scope.kind === "mine" ? (await currentUser()).uid : undefined;
    return call<FeedPage>("feedList", { uid, before });
  },
  async post(kind, author, text, media, onUpload) {
    const v = media?.video;
    if (!v) {
      await call("feedPost", { kind, text, image: media?.image, favorite: author.favorite, uiLang: uiLang() });
      return;
    }
    // Önce sunucudan yükleme izni (günde 1), sonra Storage'a yükleme; paylaşım kaydedilemezse dosya silinir
    const { path } = await call<{ path: string }>("feedVideoSlot", { type: v.type });
    const fv = await import("./feedvideo");
    await fv.uploadVideo(path, v.file, v.type, onUpload);
    try {
      await call("feedPost", { kind, text, video: { path, poster: v.poster, duration: v.duration }, favorite: author.favorite, uiLang: uiLang() });
    } catch (e) {
      await fv.removeVideo(path);
      throw e;
    }
  },
  async videoUrl(p) {
    // Adresi sunucu verir (günlük toplam izlenme tavanı dolduysa hata: videoViewLimit)
    if (!p.video || p.video.removed) return null;
    return (await call<{ url: string | null }>("feedVideoUrl", { id: p.id })).url;
  },
  async like(id, on) { await call("feedLike", { id, on }); },
  async comment(id, _author, text) { await call("feedComment", { id, text, uiLang: uiLang() }); },
  async remove(id) { await call("feedDelete", { id }); },
  async removeComment(id, cid) { await call("feedDeleteComment", { id, cid }); },
  async report(id, cid) { await call("feedReport", { id, cid }); },
  async follows(uid, kind, after) { const r = await call<{ list: FeedAuthor[]; next?: string | null }>("followList", { uid, kind, after: after ?? undefined }); return { list: r.list, next: r.next ?? null }; },
  // Takip = kişiyi kendi listesine eklemek (tek taraflı); bırakınca listeden çıkar
  async follow(uid, on) { await call(on ? "sendFriendRequest" : "removeFriend", on ? { targetUid: uid } : { friendUid: uid }); },
};

/** Profiline bakanlar: gizli kayıtta yalnızca anahtar, sayı ve zaman; açılınca oyuncu bilgisi. */
export interface ProfileView { key: string; count: number; last: number; revealed: boolean; author?: FeedAuthor }
export const profileViews = (sort: "recent" | "most") => call<{ list: ProfileView[]; total: number; price: number }>("profileViews", { sort });
export const revealView = (key: string) => call<{ author: FeedAuthor }>("revealView", { key });

const PHOTO_SENT_KEY = "wordokey.photoSent";
/**
 * Profil fotoğrafını sunucuya bildirir (akışta görünsün): "Profil fotoğrafını göster" kapalıysa ya da
 * fotoğraf yoksa sunucudaki silinir. Aynı fotoğraf (aynı hesapta) tekrar gönderilmez.
 */
export async function syncPhoto(photo: string | null): Promise<void> {
  try {
    const uid = (await currentUser()).uid;
    const sig = `${uid}:${photo ? `${photo.length}:${photo.slice(-48)}` : "none"}`;
    if (localStorage.getItem(PHOTO_SENT_KEY) === sig) return;
    await call("setProfilePhoto", { photo });
    localStorage.setItem(PHOTO_SENT_KEY, sig);
  } catch {
    /* bağlantı yoksa bir dahaki açılışta denenir */
  }
}

/** Bir oyuncunun profil fotoğrafını şikâyet et (3 farklı oyuncu şikâyet edince kaldırılır). */
export const reportPhoto = (uid: string) => call<{ ok: boolean; removed: boolean }>("reportPhoto", { uid });
