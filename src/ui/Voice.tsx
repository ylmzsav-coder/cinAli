import { useEffect, useRef, useState } from "react";
import { t } from "../i18n";
import type { VoiceControl } from "../online/voice";

const TERMS_KEY = "wordokey.voiceTerms";
const termsAccepted = () => { try { return localStorage.getItem(TERMS_KEY) === "1"; } catch { return false; } };
const acceptTerms = () => { try { localStorage.setItem(TERMS_KEY, "1"); } catch { /* yok say */ } };

/** Masadaki 🎙️ düğmesi: sesli sohbeti açar/kapatır; ilk kullanımda kuralları gösterir. */
export function VoiceButton({ voice, onNote }: { voice: VoiceControl; onNote: (text: string, error?: boolean) => void }) {
  const [ask, setAsk] = useState(false);
  const { state, peerOn, error } = voice;
  // Durum değişince kısa bilgi
  const prev = useRef({ state, peerOn });
  useEffect(() => {
    const p = prev.current;
    if (state === "on" && p.state !== "on") onNote(`🎙️ ${t("voiceConnected")}`);
    else if (state === "error" && p.state !== "error") onNote(error === "mic" ? t("voiceMicDenied") : t("voiceFailed"), true);
    else if (peerOn && !p.peerOn && state === "off") onNote(`🎙️ ${t("voicePeerOn")}`);
    else if (!peerOn && p.peerOn && (state === "on" || state === "connecting")) onNote(t("voicePeerOff"));
    prev.current = { state, peerOn };
  }, [state, peerOn, error, onNote]);
  const active = state === "on" || state === "waiting" || state === "connecting";
  const label = state === "on" ? t("voiceOn") : state === "waiting" ? t("voiceWaiting") : state === "connecting" ? t("voiceConnecting") : peerOn ? t("voiceJoin") : t("voiceShort");
  return (
    <>
      <button type="button" className={`scores-btn voice-btn voice-${state}${peerOn && !active ? " voice-invite" : ""}`} aria-pressed={active}
        title={t("voiceChat")} aria-label={`${t("voiceChat")}: ${label}`}
        onClick={() => (active ? voice.toggle() : termsAccepted() ? voice.toggle() : setAsk(true))}>
        {state === "on" ? "🎙️" : active ? "⏳" : "🎤"}<span className="scores-label">{label}</span>
      </button>
      {ask && (
        <div className="modal-bg" onClick={() => setAsk(false)}>
          <div className="modal voice-terms" role="alertdialog" aria-label={t("voiceTermsTitle")} onClick={(e) => e.stopPropagation()}>
            <h3>🎙️ {t("voiceTermsTitle")}</h3>
            <ul>
              <li>🤝 {t("voiceTerms1")}</li>
              <li>🔒 {t("voiceTerms2")}</li>
              <li>🚫 {t("voiceTerms3")}</li>
              <li>🔇 {t("voiceTerms4")}</li>
            </ul>
            <div className="modal-actions">
              <button type="button" className="primary voice-accept" onClick={() => { acceptTerms(); setAsk(false); voice.toggle(); }}>🎤 {t("voiceStart")}</button>
              <button type="button" onClick={() => setAsk(false)}>{t("cancel")}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
