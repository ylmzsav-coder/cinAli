/**
 * Telefon bildirimleri (Firebase Cloud Messaging): uygulama kapalıyken de oyun isteği, "sıra sende",
 * bekleyen oyunun sonucu ve yeni takipçi bildirimi gelir (sunucu: functions/src/push.ts).
 *
 * Yalnızca Android uygulamasında ve derlemeye google-services.json eklendiyse (VITE_PUSH=1) çalışır;
 * yoksa Firebase Messaging başlatılamaz, bu yüzden hiç çağrılmaz. Ayarlar'da Bildirimler kapatılınca
 * cihaz sunucudan silinir.
 */
import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { CLOUD, call } from "./online/cloud";
import { uiLang } from "./i18n";

export const PUSH_ON = CLOUD && import.meta.env.VITE_PUSH === "1" && Capacitor.getPlatform() === "android";
const TOKEN_KEY = "wordokey.pushToken";

let listening = false;
let lastSent = "";

/** Bildirimleri aç/kapat (açılışta ve ayar değişince). Sunucuya cihaz adresi bildirilir ya da silinir. */
export async function syncPush(enabled: boolean): Promise<void> {
  if (!PUSH_ON) return;
  try {
    if (!enabled) {
      const token = localStorage.getItem(TOKEN_KEY);
      if (token) await call("setPushToken", { token, on: false }).catch(() => {});
      localStorage.removeItem(TOKEN_KEY);
      lastSent = "";
      await PushNotifications.unregister().catch(() => {});
      return;
    }
    let perm = await PushNotifications.checkPermissions();
    if (perm.receive === "prompt" || perm.receive === "prompt-with-rationale") perm = await PushNotifications.requestPermissions();
    if (perm.receive !== "granted") return;
    if (!listening) {
      listening = true;
      await PushNotifications.addListener("registration", (tk) => {
        const key = `${tk.value}|${uiLang()}`;
        if (key === lastSent) return;
        lastSent = key;
        localStorage.setItem(TOKEN_KEY, tk.value);
        void call("setPushToken", { token: tk.value, lang: uiLang(), on: true }).catch(() => { lastSent = ""; });
      });
    }
    await PushNotifications.register();
  } catch {
    /* eklenti ya da izin yoksa sessizce geç */
  }
}

/** Bildirime dokununca: "sıra sende" bildirimi o bekleyen oyunu açar. */
export function onPushTap(open: (tableId: string) => void): () => void {
  if (!PUSH_ON) return () => {};
  const h = PushNotifications.addListener("pushNotificationActionPerformed", (e) => {
    const d = (e.notification.data ?? {}) as { kind?: string; tableId?: string };
    if (d.kind === "turn" && d.tableId) open(d.tableId);
  });
  return () => { void h.then((x) => x.remove()); };
}
