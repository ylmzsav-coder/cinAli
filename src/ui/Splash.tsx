import { setFacebookPhoto } from "./Profile";
import { AgeGate } from "./AgeGate";
import { ConsentGate } from "./ConsentGate";
import { hasConsent } from "../consent";
import { birthYear, tooYoung } from "../age";
import { LegalOverlay } from "./Terms";
import { useState } from "react";
import { type Account, type LoginMethod, loadAccount, saveAccount } from "../account";
import { errorText, t, uiLang, uiLocale } from "../i18n";
import { CLOUD, connectEmail, connectFacebook, resetPassword } from "../online/cloud";
import { BrandLogo, CinAliTile } from "./BrandLogo";


/**
 * Açılış ve giriş ekranı. İlk açılışta giriş yolu seçilir (Facebook, e-posta,
 * misafir); sonraki açılışlarda dokunmak yeterli. Her dokunuş tam ekran, yatay
 * mod ve giriş müziğini başlatır (tarayıcı bunu yalnızca dokunuşla izin verir).
 */
export function Splash({ onStart }: { onStart: () => void }) {
  const [account, setAccount] = useState<Account | null>(loadAccount);
  const [panel, setPanel] = useState<null | "email" | "soon">(null);
  const [legal, setLegal] = useState<null | "terms" | "privacy" | "community">(null);
  const [soonMethod, setSoonMethod] = useState<LoginMethod>("email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  // Yaş kapısı: doğum yılı bilinmiyorsa önce sorulur; 13 yaş altı devam edemez
  const [ageNext, setAgeNext] = useState<null | (() => void)>(null);
  // Ardından Gizlilik Politikası ve Hizmet Şartları onayı: kabul edilmeden oyuna geçilmez
  const [consentNext, setConsentNext] = useState<null | (() => void)>(null);
  const gated = (go: () => void) => {
    if (tooYoung()) return setAgeNext(() => () => {});
    if (birthYear() === null) return setAgeNext(() => () => gated(go));
    if (!hasConsent()) return setConsentNext(() => go);
    go();
  };
  const consentGate = consentNext && (
    <ConsentGate onDone={() => { const go = consentNext; setConsentNext(null); go(); }} onClose={() => setConsentNext(null)} />
  );
  const finish = (a: Account) =>
    gated(() => {
      saveAccount(a);
      setAccount(a);
      onStart();
    });

  const facebook = async () => {
    if (!CLOUD) {
      setSoonMethod("facebook");
      setPanel("soon");
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const u = await connectFacebook();
      // Facebook profil resmi Word Okey profil resmi olur (oyuncu sonra değiştirebilir)
      const fb = u.providerData.find((p) => p.providerId === "facebook.com");
      setFacebookPhoto(fb?.photoURL ? `${fb.photoURL}?type=large` : u.photoURL);
      finish({ method: "facebook" });
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const emailLogin = async (create: boolean) => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim()) || password.length < 6) {
      setErr(t("loginEmailInvalid"));
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      await connectEmail(email.trim(), password, create);
      finish({ method: "email", email: email.trim() });
    } catch {
      setErr(t(create ? "loginSignUpFailed" : "loginFailed"));
    } finally {
      setBusy(false);
    }
  };

  // Şifremi unuttum: yazılı e-postaya yenileme bağlantısı (Firebase açıkken çalışır; e-posta paneli de yalnızca o zaman görünür)
  const forgot = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setInfo(null); setErr(t("resetEmailInvalid")); return; }
    setBusy(true); setErr(null); setInfo(null);
    try {
      await resetPassword(email.trim(), uiLang());
      setInfo(t("resetSent", { email: email.trim() }));
    } catch {
      setErr(t("resetFailed"));
    } finally {
      setBusy(false);
    }
  };

  // Daha önce giriş yapılmışsa: dokun ve başla
  if (account && !panel)
    return (
      <div className="splash">
        <button type="button" className="splash-hit" onClick={() => gated(onStart)} aria-label={t("tapToStart")}>
                    <span className="splash-logo"><BrandLogo size="lg" /><CinAliTile /></span>
          <span className="splash-tap splash-play">{t("welcomePlay").toLocaleUpperCase(uiLocale())}</span>
        </button>
        <div className="splash-account">
          {account.method === "guest" ? t("accountGuest") : account.method === "facebook" ? t("accountFacebook") : t("accountEmail", { email: account.email ?? "" })}
          {" · "}
          <button type="button" className="link" onClick={() => { saveAccount(null); setAccount(null); }}>{t("changeAccount")}</button>
        </div>
        {ageNext && <AgeGate onDone={() => { const go = ageNext; setAgeNext(null); go(); }} onClose={() => setAgeNext(null)} />}
        {consentGate}
      </div>
    );

  return (
    <div className={`splash ${panel !== null ? "with-panel" : ""}`}>
            <span className="splash-logo"><BrandLogo size="lg" /><CinAliTile /></span>
      {panel === null && (
        <div className="login-buttons">
          <button type="button" className="login-btn login-fb" disabled={busy} onClick={() => void facebook()}>
            <span className="login-ico" aria-hidden>f</span><span className="login-text">{t("loginFacebook")}</span>
          </button>
          <button type="button" className="login-btn login-email" disabled={busy} onClick={() => { setErr(null); if (CLOUD) setPanel("email"); else { setSoonMethod("email"); setPanel("soon"); } }}>
            <span className="login-ico" aria-hidden>@</span><span className="login-text">{t("loginEmail")}</span>
          </button>
          <button type="button" className="login-btn login-guest" disabled={busy} onClick={() => finish({ method: "guest" })}>
            <span className="login-text">{t("loginGuest")}</span>
          </button>
        </div>
      )}
      {err && panel === null && <p className="login-err">{err}</p>}
      {panel === null && (
        <p className="login-agree">
          {t("loginAgree")}{" "}
          <button type="button" className="link" onClick={() => setLegal("terms")}>{t("termsOnly")}</button>{" · "}
          <button type="button" className="link" onClick={() => setLegal("community")}>{t("communityLink")}</button>{" · "}
          <button type="button" className="link" onClick={() => setLegal("privacy")}>{t("privacyLink")}</button>
        </p>
      )}
      {legal && <LegalOverlay kind={legal} onClose={() => setLegal(null)} />}
      {ageNext && <AgeGate onDone={() => { const go = ageNext; setAgeNext(null); go(); }} onClose={() => setAgeNext(null)} />}
      {consentGate}

      {panel === "soon" && (
        <div className="login-panel">
          <h3>{soonMethod === "facebook" ? t("loginFacebook") : t("loginEmail")}</h3>
          <p>{t("loginSoon")}</p>
          <div className="login-panel-actions">
            <button type="button" className="login-btn login-guest" onClick={() => finish({ method: "guest" })}>
              <span className="login-text">{t("loginGuestContinue")}</span>
            </button>
            <button type="button" className="link" onClick={() => setPanel(null)}>{t("back")}</button>
          </div>
        </div>
      )}

      {panel === "email" && (
        <form className="login-panel" onSubmit={(e) => { e.preventDefault(); void emailLogin(false); }}>
          <h3>@ {t("loginEmail")}</h3>
          <input type="email" autoComplete="email" placeholder={t("emailLabel")} value={email} onChange={(e) => setEmail(e.target.value)} />
          <input type="password" autoComplete="current-password" placeholder={t("passwordLabel")} value={password} onChange={(e) => setPassword(e.target.value)} />
          {err && <p className="login-err">{err}</p>}
          {info && <p className="login-info" role="status">{info}</p>}
          <button type="button" className="link login-forgot" disabled={busy} onClick={() => void forgot()}>{t("forgotPassword")}</button>
          <div className="login-panel-actions">
            <button type="submit" className="primary" disabled={busy}>{t("signIn")}</button>
            <button type="button" disabled={busy} onClick={() => void emailLogin(true)}>{t("signUp")}</button>
            <button type="button" className="link" onClick={() => setPanel(null)}>{t("back")}</button>
          </div>
        </form>
      )}
    </div>
  );
}

/** Telefon dikey tutulduğunda gösterilen uyarı (yalnızca CSS ile görünür olur). */
export function RotateHint() {
  return (
    <div className="rotate-hint" role="alert">
      <div className="rotate-phone" aria-hidden>📱</div>
      <p>{t("rotateDevice")}</p>
    </div>
  );
}

/** Dikey sayfa (Kök, Akış) açıkken telefon yatay tutulursa gösterilir; tarayıcı yönü kilitleyemediğinde
 *  (ör. Instagram/Samsung tarayıcısı) kullanıcıya telefonu dikey çevirmesini söyler (yalnızca CSS ile görünür; 29.12.2026). */
export function PortraitHint() {
  return (
    <div className="portrait-hint" role="alert">
      <div className="rotate-phone portrait" aria-hidden>📱</div>
      <p>{t("rotatePortrait")}</p>
    </div>
  );
}
