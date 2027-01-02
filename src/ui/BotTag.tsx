import { t } from "../i18n";

/** Masadaki bilgisayar oyuncunun adının yanındaki küçük robot simgesi (özgün SVG): karşıdakinin gerçek kişi olmadığı belli olsun. */
export function BotTag() {
  return (
    <svg className="bot-tag" viewBox="0 0 24 24" role="img" aria-label={t("botPlayer")}>
      <title>{t("botPlayer")}</title>
      <path d="M12 2.5 V6" stroke="#cfd8dc" strokeWidth="2" strokeLinecap="round" /><circle cx="12" cy="2.6" r="1.8" fill="#ffd54f" />
      <rect x="3.5" y="6" width="17" height="14" rx="4" fill="#cfd8dc" stroke="#37474f" strokeWidth="1.4" />
      <circle cx="8.6" cy="12" r="2.1" fill="#1565c0" /><circle cx="15.4" cy="12" r="2.1" fill="#1565c0" />
      <path d="M8.5 16.4 H15.5" stroke="#37474f" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
