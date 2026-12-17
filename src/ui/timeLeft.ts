import { t } from "../i18n";

/**
 * Kalan süreyi kısa yazar: bekleyen oyunlarda (hamle 36 saat) saniye yerine
 * "35 sa" / "12 dk"; canlı masalarda (≤ 99 sn) yine saniye.
 */
export function shortLeft(sec: number): string {
  if (sec >= 3600) return t("timeHours", { n: Math.ceil(sec / 3600) });
  if (sec > 99) return t("timeMinutes", { n: Math.ceil(sec / 60) });
  return String(sec);
}
