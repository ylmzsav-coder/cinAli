import { useState } from "react";
import { acceptConsent } from "../consent";
import { t } from "../i18n";
import { LegalOverlay } from "./Terms";

/** Oyuna başlamadan önce Gizlilik Politikası ve Hizmet Şartları onayı (kabul edilmeden oyun açılmaz). */
export function ConsentGate({ onDone, onClose }: { onDone: () => void; onClose: () => void }) {
  const [legal, setLegal] = useState<null | "terms" | "privacy">(null);
  return (
    <div className="modal-bg consent-bg">
      <div className="modal consent-gate" role="dialog" aria-modal="true" aria-label={t("consentTitle")}>
        <h3>📜 {t("consentTitle")}</h3>
        <p>{t("consentText")}</p>
        <div className="consent-links">
          <button type="button" className="consent-doc" onClick={() => setLegal("privacy")}>🔒 {t("privacyLink")}</button>
          <button type="button" className="consent-doc" onClick={() => setLegal("terms")}>📄 {t("serviceTerms")}</button>
        </div>
        <p className="muted small">{t("consentNote")}</p>
        <div className="modal-actions">
          <button type="button" className="primary consent-accept" onClick={() => { acceptConsent(); onDone(); }}>✅ {t("consentAccept")}</button>
          <button type="button" className="consent-cancel" onClick={onClose}>{t("cancel")}</button>
        </div>
      </div>
      {legal && <LegalOverlay kind={legal} onClose={() => setLegal(null)} />}
    </div>
  );
}
