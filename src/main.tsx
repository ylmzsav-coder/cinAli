import { Capacitor } from "@capacitor/core";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { installCrashReporter } from "./crash";
import { ErrorBoundary } from "./ui/ErrorBoundary";
import { unlockAudio } from "./feedback";
import "./styles.css";
import { captureSource } from "./attribution";

if (Capacitor.isNativePlatform()) {
  // Mobil uygulama: koyu zemin üzerinde açık renkli durum çubuğu
  import("@capacitor/status-bar")
    .then(({ StatusBar, Style }) => StatusBar.setStyle({ style: Style.Dark }))
    .catch(() => {});
} else {
  // Web: çevrimdışı çalışma ve "Ana ekrana ekle" için servis worker.
  // Yeni sürüm oyunun ortasında sayfayı yenilemez: açılış ekranında, menüdeyken ya da
  // uygulama arka plana geçince sessizce güncellenir. Telefonda sekme/uygulama günlerce
  // kapanmadan açık kalabildiği için yeni sürüm, uygulamaya her dönüldüğünde ve yarım
  // saatte bir ayrıca denetlenir (yoksa telefon haftalarca eski sürümde kalıyordu).
  import("virtual:pwa-register").then(({ registerSW }) => {
    let pending = false;
    const idle = () =>
      sessionStorage.getItem("wordokey.started") !== "1" ||
      (document.documentElement.dataset.screen === "hub" &&
        !document.querySelector('.modal, [role="dialog"], .photo-sheet, .legal-overlay, .lang-modal')) ||
      document.visibilityState === "hidden";
    const tryUpdate = () => {
      if (pending && idle()) {
        pending = false;
        void update(true);
      }
    };
    const update = registerSW({
      immediate: true,
      onNeedRefresh() {
        pending = true;
        tryUpdate();
        // Menüde bir pencere (profil, akış…) açıksa kapanınca güncellensin
        if (pending) setInterval(tryUpdate, 10_000);
      },
      onRegisteredSW(_url, reg) {
        if (!reg) return;
        let last = Date.now();
        const check = () => {
          if (Date.now() - last < 60_000 || !navigator.onLine) return;
          last = Date.now();
          void reg.update().catch(() => {});
        };
        setInterval(() => {
          last = 0;
          check();
        }, 30 * 60_000);
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") check();
        });
        window.addEventListener("pageshow", (e) => {
          if (e.persisted) check();
        });
      },
    });
    document.addEventListener("visibilitychange", tryUpdate);
    // Yeni servis worker devreye girince (skipWaiting) sayfa yeni sürümle yenilenir; oyunun ortasında değil,
    // menüde / açılışta / arka plandayken. İlk kurulumda (önceden servis worker yokken) yenilenmez.
    const hadController = !!navigator.serviceWorker?.controller;
    navigator.serviceWorker?.addEventListener("controllerchange", () => {
      if (!hadController) return;
      const go = () => { if (idle()) { location.reload(); return true; } return false; };
      if (!go()) {
        const id = setInterval(() => { if (go()) clearInterval(id); }, 10_000);
        document.addEventListener("visibilitychange", () => go());
      }
    });
  });
}

// Hata bildirimi: beklenmeyen hatalar sunucuya raporlanır (yönetici paneli → Hatalar)
installCrashReporter();
unlockAudio();
// Giriş müziğini önceden işle: dokunulunca takılmadan çalar
// Reklam ölçümü: oyuncunun geldiği kaynak (ilk açılışta bir kez)
void captureSource();
import("./music").then((m) => m.prepareMusic()).catch(() => {});
// El sonu müziklerini de önceden işle (giriş müziğinden sonra, boşta)
setTimeout(() => void import("./jingles").then((m) => m.prepareJingles()).catch(() => {}), 2000);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
