/**
 * Arayüz dili seçici: telefonun siyah açılır listesi yerine oyunun kendi penceresi
 * (nefti yeşil zemin, her dilin yanında bayrağı). Bayraklar özgün, sade SVG çizimlerdir.
 */
import { useState } from "react";
import { LANGS, LANG_ORDER, LangCode } from "../game/lang";
import { t } from "../i18n";

function starPoints(cx: number, cy: number, R: number, r: number, rot = 0) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = rot + (Math.PI * i) / 5 - Math.PI / 2;
    const d = i % 2 ? r : R;
    pts.push(`${(cx + d * Math.cos(a)).toFixed(2)},${(cy + d * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(" ");
}

/** Dilin bayrağı (30×20). */
export function Flag({ code, size = 28 }: { code: LangCode; size?: number }) {
  const body = (() => {
    switch (code) {
      case "tr":
        return (
          <>
            <rect width="30" height="20" fill="#e30a17" />
            <circle cx="11" cy="10" r="5" fill="#fff" />
            <circle cx="12.25" cy="10" r="4" fill="#e30a17" />
            <polygon points={starPoints(17.6, 10, 2.5, 1, -Math.PI / 2)} fill="#fff" />
          </>
        );
      case "en":
        return (
          <>
            <clipPath id="flag-uk"><rect width="30" height="20" /></clipPath>
            <g clipPath="url(#flag-uk)">
              <rect width="30" height="20" fill="#012169" />
              <path d="M0 0 L30 20 M30 0 L0 20" stroke="#fff" strokeWidth="4" />
              <path d="M0 0 L30 20 M30 0 L0 20" stroke="#c8102e" strokeWidth="1.4" />
              <path d="M15 0 V20 M0 10 H30" stroke="#fff" strokeWidth="6" />
              <path d="M15 0 V20 M0 10 H30" stroke="#c8102e" strokeWidth="3.4" />
            </g>
          </>
        );
      case "de":
        return (
          <>
            <rect width="30" height="6.67" fill="#000" />
            <rect y="6.67" width="30" height="6.67" fill="#dd0000" />
            <rect y="13.33" width="30" height="6.67" fill="#ffce00" />
          </>
        );
      case "fr":
        return (
          <>
            <rect width="10" height="20" fill="#0055a4" />
            <rect x="10" width="10" height="20" fill="#fff" />
            <rect x="20" width="10" height="20" fill="#ef4135" />
          </>
        );
      case "es":
        return (
          <>
            <rect width="30" height="20" fill="#aa151b" />
            <rect y="5" width="30" height="10" fill="#f1bf00" />
          </>
        );
      case "it":
        return (
          <>
            <rect width="10" height="20" fill="#009246" />
            <rect x="10" width="10" height="20" fill="#fff" />
            <rect x="20" width="10" height="20" fill="#ce2b37" />
          </>
        );
      case "pt":
        return (
          <>
            <rect width="12" height="20" fill="#046a38" />
            <rect x="12" width="18" height="20" fill="#da291c" />
            <circle cx="12" cy="10" r="4.2" fill="none" stroke="#ffe11a" strokeWidth="1.3" />
            <path d="M9.9 7.6 h4.2 v3.2 a2.1 2.1 0 0 1 -4.2 0 Z" fill="#fff" stroke="#da291c" strokeWidth="0.6" />
          </>
        );
      default:
        return <rect width="30" height="20" fill="#888" />;
    }
  })();
  return (
    <svg className="flag" viewBox="0 0 30 20" width={size} height={(size * 2) / 3} aria-hidden>
      {body}
      <rect width="30" height="20" fill="none" stroke="#0004" strokeWidth="0.8" />
    </svg>
  );
}

/** Ana menüdeki dil düğmesi ve açılan dil penceresi. */
export function LangPicker({ value, onChange }: { value: LangCode; onChange: (c: LangCode) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="lang-pick" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={t("language")}>
        <Flag code={value} size={26} />
        <span className="lang-pick-name">{LANGS[value].name}</span>
        <span className="lang-pick-caret" aria-hidden>▾</span>
      </button>
      {open && (
        <div className="modal-bg lang-modal-bg" onClick={() => setOpen(false)}>
          <div className="lang-modal" role="dialog" aria-label={t("language")} onClick={(e) => e.stopPropagation()}>
            <div className="lang-modal-head">
              <h3>🌐 {t("language")}</h3>
              <button type="button" className="lang-modal-x" onClick={() => setOpen(false)} aria-label={t("close")}>✕</button>
            </div>
            <div className="lang-grid" role="radiogroup">
              {LANG_ORDER.map((c) => (
                <button key={c} type="button" role="radio" aria-checked={c === value} className={`lang-opt ${c === value ? "on" : ""}`}
                  onClick={() => { onChange(c); setOpen(false); }}>
                  <Flag code={c} size={44} />
                  <span>{LANGS[c].name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
