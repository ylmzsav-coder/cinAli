import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  // Mağazada yayınlandıktan sonra değiştirilemez.
  appId: "com.wordokey.oyun",
  appName: "Word Uzay Okey",
  webDir: "dist",
  backgroundColor: "#0f5132",
  plugins: {
    SplashScreen: {
      launchShowDuration: 800,
      backgroundColor: "#0f5132",
      showSpinner: false,
    },
    LocalNotifications: {
      // Düello bildirimleri: beyaz siluet simge (android/app/src/main/res/drawable/ic_stat_notify.xml)
      smallIcon: "ic_stat_notify",
      iconColor: "#6b8e3f",
    },
  },
};

export default config;
