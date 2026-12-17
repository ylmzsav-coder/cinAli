/** Herkese açık akış (sunucu çağrıları: functions/src/feed.ts). */
import { uiLang } from "../i18n";
import { call, currentUser } from "./cloud";
import type { FeedApi, FeedPage } from "../feed";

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
};
