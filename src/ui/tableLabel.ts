import { gameOf, tableById } from "../economy/tables";
import { t } from "../i18n";

/** Masanın görünen adı: Word Okey masaları kendi adıyla; Uzay, Çiftetelli ve Word 101 oyun adı ve girişle. */
export function tableLabel(id: string): string {
  const cfg = tableById(id);
  const g = gameOf(cfg);
  if (cfg && (g === "uzay" || g === "cifte" || g === "pisti" || g === "batak")) return `${t(g === "uzay" ? "spaceTitle" : g === "pisti" ? "pistiTitle" : g === "batak" ? "batakTitle" : "ciftetelliButton")} · ${cfg.entry.toLocaleString()}`;
  if (cfg && g === "w101") return `${t(id.startsWith("w101b_") ? "duel2Title" : "duelTitle")} · ${cfg.entry.toLocaleString()}`;
  return t(`table_${id}` as "table_caylak");
}
