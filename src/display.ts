/**
 * Tam ekran ve yatay mod.
 * - Uygulamada (Android/iOS) yön, yerel proje ayarlarıyla yataya kilitlidir;
 *   durum çubuğu gizlenir.
 * - Web'de tam ekran ve yön kilidi ancak bir dokunuştan sonra istenebilir;
 *   destekleyen tarayıcılarda (Android Chrome) yatay kilitlenir, desteklemeyende
 *   (iPhone Safari) ekranda "telefonu yatay çevirin" uyarısı gösterilir.
 */
import { Capacitor, registerPlugin } from "@capacitor/core";

export async function enterFullscreenLandscape() {
  if (Capacitor.isNativePlatform()) {
    try {
      const { StatusBar } = await import("@capacitor/status-bar");
      await StatusBar.hide();
    } catch {
      /* yok say */
    }
    return;
  }
  try {
    const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
    if (!document.fullscreenElement) {
      if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: "hide" });
      else await el.webkitRequestFullscreen?.();
    }
  } catch {
    /* tarayıcı izin vermedi */
  }
  try {
    const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    await o.lock?.("landscape");
  } catch {
    /* desteklenmiyor (ör. iPhone Safari, masaüstü) */
  }
}

/**
 * Akış sayfaları dikey açılır, oyun yatay kalır. Android uygulamasında yerel "Orientation" eklentisi
 * yönü değiştirir; web'de tarayıcı izin verirse (tam ekran Android Chrome) yön kilitlenir, vermezse
 * telefon elle çevrilebilir ("yatay çevirin" uyarısı bu sırada gösterilmez).
 */
const Orientation = registerPlugin<{ set(o: { portrait: boolean }): Promise<void> }>("Orientation");

export async function setPortraitPage(on: boolean) {
  document.documentElement.classList.toggle("portrait-page", on);
  if (Capacitor.getPlatform() === "android") {
    try { await Orientation.set({ portrait: on }); } catch { /* eski sürüm: yön değişmez */ }
    return;
  }
  if (Capacitor.isNativePlatform()) return;
  // Web'de yön kilidi yalnızca tam ekranda çalışır: tam ekran değilse önce tam ekrana geç
  // (Samsung tablet tarayıcısında profil sayfası dikey açılmıyordu, 25.12.2026). Dokunuştan hemen sonra çağrıldığı için izin verilir.
  if (on && !document.fullscreenElement && window.matchMedia?.("(pointer: coarse)").matches) {
    try {
      const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
      if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: "hide" });
      else await el.webkitRequestFullscreen?.();
    } catch { /* tarayıcı izin vermedi */ }
  }
  try {
    const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    await o.lock?.(on ? "portrait" : "landscape");
  } catch {
    /* desteklenmiyor */
  }
}
