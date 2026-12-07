import { useState } from "react";
import { MIN_AGE, ageOf, setBirthYear } from "../age";
import { t } from "../i18n";

/** Doğum yılı sorusu (girişte bir kez). 13 yaşından küçükse oyuna devam edilemez. */
export function AgeGate({ onDone, onClose }: { onDone: () => void; onClose: () => void }) {
  const now = new Date().getFullYear();
  const [year, setYear] = useState<number | "">("");
  const [blocked, setBlocked] = useState(false);
  const [picking, setPicking] = useState(false);
  const submit = () => {
    if (year === "") return;
    setBirthYear(year);
    if (ageOf(year) < MIN_AGE) setBlocked(true);
    else onDone();
  };
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal age-gate" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t("ageTitle")}>
        {blocked ? (
          <>
            <h3>🙏 {t("ageTooYoungTitle")}</h3>
            <p>{t("ageTooYoung", { n: MIN_AGE })}</p>
          </>
        ) : (
          <>
            <h3>🎂 {t("ageTitle")}</h3>
            <p className="muted small">{t("ageWhy")}</p>
            {/* Telefonun siyah açılır listesi yerine oyunun nefti yeşil penceresi (dil seçici gibi) */}
            <button type="button" className="lang-pick year-pick" onClick={() => setPicking(true)} aria-haspopup="dialog" aria-label={t("ageTitle")}>
              <span>{year === "" ? t("ageSelect") : year}</span>
              <span className="lang-pick-caret" aria-hidden>▾</span>
            </button>
            <div className="modal-actions">
              <button type="button" className="primary" disabled={year === ""} onClick={submit}>{t("continue")}</button>
              <button type="button" onClick={onClose}>{t("cancel")}</button>
            </div>
          </>
        )}
      </div>
      {picking && (
        <div className="modal-bg lang-modal-bg" onClick={(e) => { e.stopPropagation(); setPicking(false); }}>
          <div className="lang-modal year-modal" role="dialog" aria-label={t("ageSelect")} onClick={(e) => e.stopPropagation()}>
            <div className="lang-modal-head">
              <h3>🎂 {t("ageSelect")}</h3>
              <button type="button" className="lang-modal-x" onClick={() => setPicking(false)} aria-label={t("close")}>✕</button>
            </div>
            <div className="year-grid" role="radiogroup">
              {Array.from({ length: 100 }, (_, i) => now - i).map((y) => (
                <button key={y} type="button" role="radio" aria-checked={y === year} className={`lang-opt year-opt ${y === year ? "on" : ""}`}
                  onClick={() => { setYear(y); setPicking(false); }}>{y}</button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
