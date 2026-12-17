/** Herkese açık akış (sunucu çağrıları: functions/src/feed.ts). */
import { uiLang } from "../i18n";
import { call, currentUser } from "./cloud";
import type { FeedApi, FeedAuthor, FeedPage } from "../feed";

export const cloudFeed: FeedApi = {
  async list(scope, before) {
    const uid = scope.kind === "player" ? scope.uid : scope.kind === "mine" ? (await currentUser()).uid : undefined;
    return call<FeedPage>("feedList", { uid, before });
  },
  async post(kind, author, text, image) {
    await call("feedPost", { kind, text, image, favorite: author.favorite, uiLang: uiLang() });
  },
  async like(id, on) { await call("feedLike", { id, on }); },
  async comment(id, _author, text) { await call("feedComment", { id, text, uiLang: uiLang() }); },
  async remove(id) { await call("feedDelete", { id }); },
  async removeComment(id, cid) { await call("feedDeleteComment", { id, cid }); },
  async report(id, cid) { await call("feedReport", { id, cid }); },
  async follows(uid, kind) { return (await call<{ list: FeedAuthor[] }>("followList", { uid, kind })).list; },
};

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
