import { RATE_TIERS, type TableConfig, allowedTierTables, rateTooHigh, tableTierIndex } from "../economy/tables";
import { t } from "../i18n";
import type { myRate } from "../stats";

/** Başarı oranı şartını karşılamayan oyuncuya gösterilen uyarı (Sosyete %76, Fifty Cent %50, Çarli %31). */
export function rateBlockMessage(tb: TableConfig, me: ReturnType<typeof myRate>): { title: string; text: string } {
  const p = { need: tb.minRate ?? 0, rate: me.rate, won: me.won, played: me.played };
  // Üst sınır: oyuncu yalnızca kendi seviyesinin masasında ve bir alt grupta oynar
  if (rateTooHigh(tb, me.rate, me.played)) {
    const [own, below] = allowedTierTables(me.rate).map((x) => t(`table_${x}` as "table_caylak"));
    const table = t(`table_${RATE_TIERS[tableTierIndex(tb) ?? 0].table}` as "table_caylak");
    if (!below) return { title: t("rateHighTitle", { table }), text: t("rateHighTextCarli", { ...p, tier: own, own }) };
    return { title: t("rateHighTitle", { table }), text: t("rateHighText", { ...p, tier: own, own, below, table }) };
  }
  if (tb.id.startsWith("ozel")) return { title: t("rateBlockTitleOzel"), text: t("rateBlockTextOzel", p) };
  if (tb.id.startsWith("carli")) return { title: t("rateBlockTitleCarli"), text: t("rateBlockTextCarli", p) };
  return { title: t("rateBlockTitle"), text: t("rateBlockText", p) };
}
