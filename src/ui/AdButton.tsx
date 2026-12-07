/**
 * Ana menüdeki "İzle kazan" düğmesi: ödüllü reklam izleyip çip kazanma (mağazadan buraya taşındı).
 */
import { useEffect, useState } from "react";
import { adsAvailable, showRewardedAd } from "../economy/store";
import { AD_DAILY_LIMIT, AD_REWARD, wallet } from "../economy/wallet";
import { useWallet } from "../economy/useWallet";
import { errorText, t, tk } from "../i18n";

export function AdButton() {
  useWallet(); // kalan hak sayısı bakiye değişince yenilensin
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const left = Math.max(0, wallet.adsLeftToday());
  useEffect(() => {
    if (!msg) return;
    const id = window.setTimeout(() => setMsg(null), 2600);
    return () => window.clearTimeout(id);
  }, [msg]);

  const watch = async () => {
    if (busy) return;
    if (!adsAvailable()) { setMsg(t("adsSoon")); return; }
    if (left <= 0) { setMsg(tk("err.adLimit")); return; }
    setBusy(true);
    setMsg(t("adPlaying"));
    try {
      if (await showRewardedAd()) {
        await wallet.rewardAd();
        setMsg(t("adRewarded", { n: AD_REWARD }));
      } else setMsg(null);
    } catch (e) {
      setMsg(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className={`ad-btn ${busy ? "busy" : ""}`} onClick={watch}
        aria-label={`${t("watchEarn")} · ${t("adDesc", { n: AD_REWARD, left })}`}>
        <span className="ad-btn-ico" aria-hidden>🎬<span className="ad-btn-coin">🪙</span></span>
        <span className="ad-btn-text">
          <b>{t("watchEarn")}</b>
          <small>+{AD_REWARD} · {left}/{AD_DAILY_LIMIT}</small>
        </span>
      </button>
      {msg && <div className="ad-toast" role="status">{msg}</div>}
    </>
  );
}
