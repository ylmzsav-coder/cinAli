/**
 * "… seni takip etmeye başladı" bildirimleri: ana menü sunucuya bakarken yeni bir takipçi görürse
 * Bildirimler açıksa telefona da bildirim düşer (yalnızca uygulamada; aynı bildirim bir kez).
 */
import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { t } from "./i18n";
import type { FollowNotice } from "./online/social";

const SEEN_KEY = "wordokey.followNotified";
const ID_BASE = 8000;

function seen(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(SEEN_KEY) || "{}") as Record<string, number>; } catch { return {}; }
}

/** Daha önce telefona bildirilmemiş takip bildirimleri (aynı kişi yeniden takip ederse yeni sayılır). */
export function freshNotices(list: FollowNotice[]): FollowNotice[] {
  const s = seen();
  return list.filter((n) => (s[n.id] ?? 0) < n.at);
}

export async function notifyFollows(list: FollowNotice[], enabled: boolean): Promise<void> {
  const fresh = freshNotices(list);
  if (!fresh.length) return;
  const s = seen();
  for (const n of fresh) s[n.id] = n.at;
  // Kayıt şişmesin: en yeni 100 bildirim tutulur
  const keep = Object.entries(s).sort((a, b) => b[1] - a[1]).slice(0, 100);
  localStorage.setItem(SEEN_KEY, JSON.stringify(Object.fromEntries(keep)));
  if (!enabled || !Capacitor.isNativePlatform()) return;
  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== "granted") return;
    await LocalNotifications.schedule({
      notifications: fresh.slice(0, 5).map((n, i) => ({
        id: ID_BASE + ((n.at / 1000 + i) % 900 | 0),
        title: t(n.kind === "thanks" ? "noticeThanksTitle" : "noticeFollowTitle"),
        body: t(n.kind === "thanks" ? "noticeThanks" : "noticeFollow", { name: n.name }),
        smallIcon: "ic_stat_notify",
        iconColor: "#6b8e3f",
      })),
    });
  } catch {
    /* izin ya da eklenti yoksa sessizce geç */
  }
}

const TURN_KEY = "wordokey.asyncTurns";
/**
 * Bekleyen oyunlarda "sıra sende" sayısı arttıysa telefona bildirim (uygulama açıkken).
 * Son görülen sayı saklanır; azalınca yalnızca kayıt güncellenir.
 */
export async function notifyAsyncTurns(n: number, enabled: boolean): Promise<void> {
  const before = Number(localStorage.getItem(TURN_KEY) ?? 0) || 0;
  localStorage.setItem(TURN_KEY, String(n));
  if (n <= before || !enabled || !Capacitor.isNativePlatform()) return;
  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== "granted") return;
    await LocalNotifications.schedule({
      notifications: [{ id: ID_BASE + 950, title: t("asyncTurnNotifyTitle"), body: t("asyncTurnNotifyBody"), smallIcon: "ic_stat_notify", iconColor: "#6b8e3f" }],
    });
  } catch {
    /* izin ya da eklenti yoksa sessizce geç */
  }
}
