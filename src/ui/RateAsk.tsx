import { useState } from "react";
import { t } from "../i18n";
import { appStoreUrl, markRated, openStoreReview, playUrl } from "../rate";

/** "Bizi değerlendir" penceresi: davet hediyesi alan oyunculara ana menüde (günde bir kez, değerlendirene dek). */
export function RateAskModal({ onClose }: { onClose: () => void }) {
  const [choose, setChoose] = useState(false);
  const go = () => {
    markRated();
    if (!openStoreReview()) return setChoose(true);
    setTimeout(() => { if (document.visibilityState === "visible") setChoose(true); else onClose(); }, 1500);
  };
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal rate-ask-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t("rateAskTitle")}>
        <p className="rate-ask-stars" aria-hidden>⭐⭐⭐⭐⭐</p>
        <h3>{t("rateAskTitle")}</h3>
        <p>{t("rateSub")}</p>
        {choose && (
          <div className="rate-stores">
            <a className="store-btn" href={playUrl} target="_blank" rel="noopener noreferrer">▶ Google Play</a>
            {appStoreUrl
              ? <a className="store-btn" href={appStoreUrl} target="_blank" rel="noopener noreferrer">App Store</a>
              : <span className="store-btn off">App Store · {t("soon")}</span>}
          </div>
        )}
        <div className="modal-actions">
          <button type="button" onClick={onClose}>{t("rateAskLater")}</button>
          {!choose && <button type="button" className="primary" onClick={go}>⭐ {t("rateAskGo")}</button>}
        </div>
      </div>
    </div>
  );
}
