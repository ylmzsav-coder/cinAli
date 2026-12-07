/**
 * Ana menüdeki fıstık yeşili "Çevrimiçi oyuncu" düğmesi. Çevrimiçi oyun açıkken gerçek sayıyı
 * (sunucudan, dakikada bir) yazının altında gösterir; kapalıyken yalnızca yazı vardır.
 */
import { useEffect, useState } from "react";
import { CLOUD } from "../online/cloud";
import { onlineCount } from "../online/social";
import { formatNumber, t } from "../i18n";

export function OnlineCount() {
  const [n, setN] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const load = () => { if (CLOUD) onlineCount().then((r) => setN(r.count), () => {}); };
  useEffect(() => {
    if (!CLOUD) return;
    load();
    const id = window.setInterval(() => { if (document.visibilityState === "visible") load(); }, 60_000);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    if (!msg) return;
    const id = window.setTimeout(() => setMsg(null), 3000);
    return () => window.clearTimeout(id);
  }, [msg]);
  return (
    <>
      <button type="button" className="online-btn" onClick={() => (CLOUD ? load() : setMsg(t("onlinePlayersSoon")))}
        aria-label={n !== null ? `${t("onlinePlayers")}: ${formatNumber(n)}` : t("onlinePlayers")}>
        <span className="online-dot" aria-hidden />
        <span className="online-text">
          <b>{t("onlinePlayers")}</b>
          {n !== null && <span className="online-n">{formatNumber(n)}</span>}
        </span>
      </button>
      {msg && <div className="ad-toast" role="status">{msg}</div>}
    </>
  );
}
