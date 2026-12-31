import { t, uiLang } from "../i18n";
import { useState } from "react";
import { acceptChatTerms, communityFor, licensesFor, privacyFor, salesConsented, salesFor, setSalesConsent, termsFor } from "../terms";

/** Kullanım Koşulları ya da Gizlilik Politikası sayfası. */
export type LegalKind = "terms" | "privacy" | "community" | "licenses" | "sales";
export function Terms({ onBack, kind = "terms" }: { onBack: () => void; kind?: LegalKind }) {
  const doc = kind === "privacy" ? privacyFor(uiLang()) : kind === "community" ? communityFor(uiLang()) : kind === "licenses" ? licensesFor(uiLang()) : kind === "sales" ? salesFor(uiLang()) : termsFor(uiLang());
  const extra = kind !== "terms" ? (doc as ReturnType<typeof privacyFor>) : null;
  return (
    <div className="page terms-page">
      <button type="button" className="link" onClick={onBack}>{t("back")}</button>
      {extra?.note && <p className="muted small">🌐 {extra.note}</p>}
      <h1>{doc.title}</h1>
      <p className="muted small">{doc.updated}</p>
      {extra && <p>{extra.intro}</p>}
      {doc.sections.map((s) => (
        <section key={s.h}>
          <h2>{s.h}</h2>
          <ul className="rules">{s.items.map((x, i) => <li key={i}>{x}</li>)}</ul>
        </section>
      ))}
    </div>
  );
}

/** Tam ekran yasal metin (giriş ekranından açılır). */
export function LegalOverlay({ kind, onClose }: { kind: LegalKind; onClose: () => void }) {
  return <div className="legal-overlay"><Terms kind={kind} onBack={onClose} /></div>;
}

/** Sohbetli odaya (Sosyete, Fifty Cent, Çarli) ilk girişte gösterilen kurallar ve kayıt uyarısı: kabul edilmeden oda açılmaz. */
export function ChatTermsModal({ onAccept, onClose, onRead, onPrivacy, onCommunity, room }: { onAccept: () => void; onClose: () => void; onRead: () => void; onPrivacy?: () => void; onCommunity?: () => void; room: "sosyete" | "fifty" | "carli" | "cifte" | "uzay" | "pisti" | "tavla" | "batak" | "okey" | "duel1" | "duel2" }) {
  const title = room === "sosyete" ? t("sosyeteTermsTitle") : room === "carli" ? t("carliTermsTitle") : room === "duel2" ? t("duel2TermsTitle") : room === "duel1" ? t("duel1TermsTitle") : room === "cifte" ? t("cifteTermsTitle") : room === "uzay" ? t("uzayTermsTitle") : room === "pisti" ? t("pistiTermsTitle") : room === "tavla" ? t("tavlaTermsTitle") : room === "batak" ? t("batakTermsTitle") : room === "okey" ? t("okeyTermsTitle") : t("fiftyTermsTitle");
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal chat-terms" onClick={(e) => e.stopPropagation()} role="alertdialog" aria-label={title}>
        <h3>⚠️ {title}</h3>
        <ul>
          <li>🚫 {t("chatTerms1")}</li>
          <li>📵 {t("chatTerms2")}</li>
          <li>🗂️ {t("chatTerms3")}</li>
          <li>⛔ {t("chatTerms4")}</li>
          {(room === "sosyete" || room === "fifty" || room === "duel2" || room === "cifte" || room === "uzay" || room === "okey") && (
            <>
              <li>🎙️ {t(room === "duel2" ? "duel2TermsVoice1" : room === "fifty" ? "fiftyTermsVoice1" : room === "okey" ? "okeyTermsVoice1" : room === "cifte" ? "cifteTermsVoice1" : room === "uzay" ? "uzayTermsVoice1" : "sosyeteTermsVoice1")}</li>
              <li>🔇 {t("chatTermsVoice2")}</li>
            </>
          )}
          <li>🔞 {room === "sosyete" ? t("sosyeteTerms5") : room === "carli" ? t("carliTerms5") : room === "duel2" ? t("duel2Terms5") : room === "duel1" ? t("duel1Terms5") : room === "cifte" ? t("cifteTerms5") : room === "uzay" ? t("uzayTerms5") : room === "pisti" ? t("pistiTerms5") : room === "tavla" ? t("tavlaTerms5") : room === "batak" ? t("batakTerms5") : room === "okey" ? t("okeyTerms5") : t("fiftyTerms5")}</li>
        </ul>
        <div className="legal-links">
          <button type="button" className="link" onClick={onRead}>{t("termsOnly")}</button>
          {onCommunity && <button type="button" className="link" onClick={onCommunity}>{t("communityLink")}</button>}
          {onPrivacy && <button type="button" className="link" onClick={onPrivacy}>{t("privacyLink")}</button>}
        </div>
        <div className="modal-actions">
          <button type="button" className="primary" onClick={() => { acceptChatTerms(room); onAccept(); }}>{t("chatTermsAccept")}</button>
          <button type="button" onClick={onClose}>{t("cancel")}</button>
        </div>
      </div>
    </div>
  );
}

/**
 * Satın alma onayı (Mesafeli Sözleşmeler Yönetmeliği): işaretlenmeden satın alma düğmeleri çalışmaz.
 * Onay bu oturum boyunca hatırlanır.
 */
export function PurchaseConsent({ onChange }: { onChange?: (ok: boolean) => void }) {
  const [ok, setOk] = useState(salesConsented);
  const [show, setShow] = useState(false);
  return (
    <div className="purchase-consent">
      <label>
        <input type="checkbox" checked={ok} onChange={(e) => { setOk(e.target.checked); setSalesConsent(e.target.checked); onChange?.(e.target.checked); }} />
        <span>
          <button type="button" className="link" onClick={(e) => { e.preventDefault(); setShow(true); }}>{t("salesLink")}</button>{" "}
          {t("salesConsent")}
        </span>
      </label>
      {show && <LegalOverlay kind="sales" onClose={() => setShow(false)} />}
    </div>
  );
}
