/**
 * Telefon ve web bildirimleri (Firebase Cloud Messaging): uygulama ya da sayfa kapalıyken de oyun isteği,
 * "sıra sende", bekleyen oyunun sonucu ve yeni takipçi bildirimi gelir (sunucu: functions/src/push.ts).
 *
 * Android: derlemeye google-services.json eklendiyse (VITE_PUSH=1). Yoksa Firebase Messaging başlatılamaz,
 * bu yüzden hiç çağrılmaz.
 * Web: Web Push anahtarı (VITE_FIREBASE_VAPID_KEY) tanımlıysa ve tarayıcı destekliyorsa. Tarayıcı izni
 * yalnızca oyuncu Ayarlar'daki "Bu tarayıcıda bildirimlere izin ver" düğmesine basınca istenir; bildirimi
 * servis worker gösterir (public/push-sw.js).
 * Ayarlar'da Bildirimler kapatılınca cihaz sunucudan silinir.
 */
import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { CLOUD, call, firebaseApp } from "./online/cloud";
import { uiLang } from "./i18n";

const VAPID = import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined;
const ANDROID_PUSH = CLOUD && import.meta.env.VITE_PUSH === "1" && Capacitor.getPlatform() === "android";
const WEB_PUSH = CLOUD && !!VAPID && !Capacitor.isNativePlatform() && typeof window !== "undefined"
  && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
/** Bu cihazda uygulama kapalıyken bildirim alınabilir mi. */
export const PUSH_ON = ANDROID_PUSH || WEB_PUSH;
export const WEB_PUSH_ON = WEB_PUSH;
const TOKEN_KEY = "wordokey.pushToken";

let listening = false;
let lastSent = "";

function sendToken(token: string) {
  const key = `${token}|${uiLang()}`;
  if (key === lastSent) return;
  lastSent = key;
  localStorage.setItem(TOKEN_KEY, token);
  void call("setPushToken", { token, lang: uiLang(), on: true }).catch(() => { lastSent = ""; });
}

async function forget() {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) await call("setPushToken", { token, on: false }).catch(() => {});
  localStorage.removeItem(TOKEN_KEY);
  lastSent = "";
}

/** Web: servis worker'ın aboneliğiyle Firebase'den cihaz adresi alınır. */
async function webToken(): Promise<void> {
  const { getMessaging, getToken, isSupported } = await import("firebase/messaging");
  if (!(await isSupported())) return;
  const reg = await navigator.serviceWorker.ready;
  const token = await getToken(getMessaging(firebaseApp()), { vapidKey: VAPID, serviceWorkerRegistration: reg });
  if (token) sendToken(token);
}

/** Web tarayıcı izni: "default" (sorulmadı), "granted", "denied"; desteklenmiyorsa null. */
export function webPushPermission(): NotificationPermission | null {
  return WEB_PUSH ? Notification.permission : null;
}

/** Ayarlar'daki düğme: tarayıcıdan izin ister (oyuncu dokununca), verilirse cihazı kaydeder. */
export async function askWebPush(): Promise<NotificationPermission | null> {
  if (!WEB_PUSH) return null;
  const p = await Notification.requestPermission();
  if (p === "granted") await webToken().catch(() => {});
  return p;
}

/** Bildirimleri aç/kapat (açılışta ve ayar değişince). Sunucuya cihaz adresi bildirilir ya da silinir. */
export async function syncPush(enabled: boolean): Promise<void> {
  if (!PUSH_ON) return;
  try {
    if (WEB_PUSH) {
      if (!enabled) {
        await forget();
        const { deleteToken, getMessaging } = await import("firebase/messaging");
        await deleteToken(getMessaging(firebaseApp())).catch(() => {});
        return;
      }
      // İzin daha önce verildiyse sessizce yenilenir; verilmediyse Ayarlar'daki düğme bekler
      if (Notification.permission === "granted") await webToken();
      return;
    }
    if (!enabled) {
      await forget();
      await PushNotifications.unregister().catch(() => {});
      return;
    }
    let perm = await PushNotifications.checkPermissions();
    if (perm.receive === "prompt" || perm.receive === "prompt-with-rationale") perm = await PushNotifications.requestPermissions();
    if (perm.receive !== "granted") return;
    if (!listening) {
      listening = true;
      await PushNotifications.addListener("registration", (tk) => sendToken(tk.value));
    }
    await PushNotifications.register();
  } catch {
    /* eklenti ya da izin yoksa sessizce geç */
  }
}

/** Bildirime dokununca: "sıra sende" bildirimi o bekleyen oyunu açar. */
export function onPushTap(open: (tableId: string) => void): () => void {
  if (WEB_PUSH) {
    // Sayfa kapalıyken tıklandı: servis worker sayfayı ?pushTable=… ile açar
    const q = new URLSearchParams(location.search);
    const id = q.get("pushTable");
    if (id) {
      q.delete("pushTable");
      history.replaceState(null, "", `${location.pathname}${q.toString() ? `?${q}` : ""}${location.hash}`);
      setTimeout(() => open(id), 0);
    }
    // Sayfa açıkken tıklandı: servis worker mesaj gönderir
    const onMsg = (e: MessageEvent) => {
      const d = e.data as { type?: string; kind?: string; tableId?: string } | null;
      if (d?.type === "push-tap" && d.kind === "turn" && d.tableId) open(d.tableId);
    };
    navigator.serviceWorker.addEventListener("message", onMsg);
    return () => navigator.serviceWorker.removeEventListener("message", onMsg);
  }
  if (!ANDROID_PUSH) return () => {};
  const h = PushNotifications.addListener("pushNotificationActionPerformed", (e) => {
    const d = (e.notification.data ?? {}) as { kind?: string; tableId?: string };
    if (d.kind === "turn" && d.tableId) open(d.tableId);
  });
  return () => { void h.then((x) => x.remove()); };
}
