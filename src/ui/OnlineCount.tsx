/**
 * Ana menüdeki fıstık yeşili "Çevrimiçi" düğmesi: yazının altında gerçek çevrimiçi oyuncu sayısı
 * (sunucudan, dakikada bir). Sayı ilk kez ONLINE_SHOW_AT'e (999) ulaşana kadar gizlidir; sunucu
 * bunu kalıcı olarak işaretler, o andan sonra düğme hep görünür (bu cihazda da hatırlanır).
 */
import { useEffect, useState } from "react";
import { ONLINE_SHOW_AT } from "../economy/config";
import { CLOUD } from "../online/cloud";
import { onlineCount } from "../online/social";
import { formatNumber, t } from "../i18n";

const SHOWN_KEY = "wordokey.onlineShown";

export function OnlineCount() {
  const [n, setN] = useState<number | null>(null);
  const [shown, setShown] = useState(() => { try { return localStorage.getItem(SHOWN_KEY) === "1"; } catch { return false; } });
  const load = () => {
    if (!CLOUD) return;
    onlineCount().then((r) => {
      setN(r.count);
      if (r.shown || r.count >= ONLINE_SHOW_AT) {
        setShown(true);
        try { localStorage.setItem(SHOWN_KEY, "1"); } catch { /* yok say */ }
      }
    }, () => {});
  };
  useEffect(() => {
    if (!CLOUD) return;
    load();
    const id = window.setInterval(() => { if (document.visibilityState === "visible") load(); }, 60_000);
    return () => window.clearInterval(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!CLOUD || !shown) return null;
  return (
    <button type="button" className="online-btn" onClick={load}
      aria-label={n !== null ? `${t("onlinePlayers")}: ${formatNumber(n)}` : t("onlinePlayers")}>
      <span className="online-dot" aria-hidden />
      <span className="online-text">
        <b>{t("onlinePlayers")}</b>
        <span className="online-n">{n !== null ? formatNumber(n) : "…"}</span>
      </span>
    </button>
  );
}
