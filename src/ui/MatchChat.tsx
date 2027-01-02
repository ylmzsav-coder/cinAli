import { useEffect, useRef, useState } from "react";
import { BOT_REPLIES, BUBBLE_MS, CHAT_COOLDOWN_MS, CHAT_MESSAGES, EMOJIS, HELLO_MESSAGES, MAX_TEXT, type ChatEvent, type ChatMessageId } from "../online/chat";
import type { VoiceControl } from "../online/voice";
import { errorText, t } from "../i18n";
import { chatBlockNote } from "../chatFilter";
import { pop } from "../feedback";
import { isAdult } from "../age";
import { chatTermsAccepted } from "../terms";
import { ChatTermsModal, LegalOverlay, type LegalKind } from "./Terms";
import { VoiceButton } from "./Voice";
import type { ChatChannel } from "./Game";
import { chatDemo } from "../chatDemo";

const ME = 0;

/**
 * Çiftetelli ve Uzay masasında sohbet: hazır mesaj ve emoji (herkes), serbest yazışma (18+, küfür filtresi
 * sunucuda) ve sesli sohbet düğmesi (çevrimiçi). Bilgisayara karşı oyunda hiç görünmez
 * (yalnızca deneme ayarıyla, bkz. chatDemo.ts).
 */
export function MatchChat({ room = "cifte", chat, voice, names, sound, onNote }: {
  room?: "cifte" | "uzay" | "pisti" | "tavla" | "okey" | "batak";
  chat?: ChatChannel;
  voice?: VoiceControl;
  /** Görünümdeki koltuk sırasıyla oyuncu adları (0 = biz) */
  names: string[];
  sound: boolean;
  onNote: (text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [terms, setTerms] = useState(false);
  const [legal, setLegal] = useState<LegalKind | null>(null);
  const [local, setLocal] = useState<ChatEvent[]>([]);
  const events = chat ? chat.events : local;
  const textOk = isAdult() && (chat ? !!chat.sendText : true);
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const lastSent = useRef(0);

  // Balonlar: son mesajlar kısa süre ekranda kalır
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const ts = Date.now();
    const ends = events.map((e) => e.at + BUBBLE_MS).filter((x) => x > ts);
    if (!ends.length) return;
    const id = window.setTimeout(() => setNow(Date.now()), Math.min(...ends) - ts + 20);
    return () => window.clearTimeout(id);
  }, [events, now]);
  const seen = useRef(0);
  useEffect(() => {
    const fresh = events.filter((e) => e.at > seen.current);
    if (!fresh.length) return;
    seen.current = Math.max(...fresh.map((e) => e.at));
    setNow(Date.now());
    if (sound && fresh.some((e) => e.seat !== ME && Date.now() - e.at < BUBBLE_MS)) pop();
  }, [events, sound]);
  const live = events.filter((e) => now - e.at < BUBBLE_MS && (textOk || e.kind !== "text")).sort((a, b) => a.at - b.at).slice(-3);
  const history = events.filter((e) => e.kind === "text").sort((a, b) => a.at - b.at).slice(-8);

  const label = (e: ChatEvent) => (e.kind === "emoji" ? e.id : e.kind === "text" ? e.text : e.kind === "gift" ? `🎁 → ${e.text ?? ""}` : t(`chat_${e.id}` as "chat_hello"));

  const botReply = (ev: ChatEvent) => {
    const seat = 1 + Math.floor(Math.random() * Math.max(1, names.length - 1));
    const reply = ev.kind === "msg" ? BOT_REPLIES[ev.id as ChatMessageId]?.[0] : undefined;
    if (reply) setTimeout(() => setLocal((p) => [...p.slice(-20), { seat, kind: "msg", id: reply, at: Date.now() }]), 1300);
    else if (Math.random() < 0.5) setTimeout(() => setLocal((p) => [...p.slice(-20), { seat, kind: "emoji", id: ["👍", "😂", "😮", "🔥"][Math.floor(Math.random() * 4)], at: Date.now() }]), 1300);
  };

  const send = (kind: "msg" | "emoji", id: string) => {
    if (Date.now() - lastSent.current < CHAT_COOLDOWN_MS) return;
    lastSent.current = Date.now();
    setOpen(false);
    if (chat) { chat.send(kind, id).catch((e) => onNote(errorText(e))); return; }
    const ev: ChatEvent = { seat: ME, kind, id, at: Date.now() };
    setLocal((p) => [...p.slice(-20), ev]);
    botReply(ev);
  };

  const sendText = async () => {
    const text = draft.trim();
    if (!text || !textOk) return;
    const blockedNote = chatBlockNote(text);
    if (blockedNote) { setNote(blockedNote); return; }
    if (!chat?.sendText) {
      const ev: ChatEvent = { seat: ME, kind: "text", id: "", text, at: Date.now() };
      setLocal((p) => [...p.slice(-20), ev]);
      setDraft("");
      botReply(ev);
      return;
    }
    try {
      const res = await chat.sendText(text);
      if (res.ok) { setDraft(""); setNote(null); }
      else if (res.muted) setNote(t("chatMutedNow"));
      else if (res.blocked) setNote(t("profanityBlocked", { n: res.strikesLeft ?? 0 }));
    } catch (e) {
      setNote(errorText(e));
    }
  };

  // 18 yaş üstü oyuncu sohbeti ilk açışta kuralları onaylar
  const toggle = () => (open ? setOpen(false) : isAdult() && !chatTermsAccepted(room) ? setTerms(true) : setOpen(true));

  // Bilgisayara karşı oyunda sohbet düğmesi yok: karşıda okuyacak kimse olmaz (02.01.2027)
  if (!chat && !chatDemo()) return null;

  return (
    <>
      {voice && <VoiceButton voice={voice} onNote={(text) => onNote(text)} />}
      <button type="button" className={`chat-btn ct-chat-btn ${open ? "on" : ""}`} onClick={toggle} aria-label={t("chatOpen")} aria-expanded={open}>
        💬<span className="chat-room-label"> {t("chatNow")}</span>
      </button>
      {live.length > 0 && (
        <div className="ct-bubbles" role="status">
          {live.map((e) => (
            <span key={`${e.at}-${e.seat}`} className={`bubble ${e.seat === ME ? "mine" : ""} ${e.kind === "emoji" ? "bubble-emoji" : ""}`}>
              <b>{names[e.seat] ?? ""}:</b> {label(e)}
            </span>
          ))}
        </div>
      )}
      {open && (
        <div className="ct-chat-bg" onClick={() => setOpen(false)}>
          <section className="chat-panel ct-chat-panel" aria-label={t("chat")} onClick={(e) => e.stopPropagation()}>
            <div className="chat-emojis">
              {EMOJIS.map((e) => <button type="button" key={e} onClick={() => send("emoji", e)}>{e}</button>)}
            </div>
            <div className="chat-msgs">
              {CHAT_MESSAGES.filter((m) => !HELLO_MESSAGES.includes(m) && m !== "niceWord").map((m) => (
                <button type="button" key={m} onClick={() => send("msg", m)}>{t(`chat_${m}`)}</button>
              ))}
            </div>
            {textOk && (
              <>
                {history.length > 0 && (
                  <ul className="chat-history">
                    {history.map((e) => <li key={`${e.at}-${e.seat}`}><b>{names[e.seat] ?? ""}:</b> {e.text}</li>)}
                  </ul>
                )}
                <form className="chat-input" onSubmit={(e) => { e.preventDefault(); void sendText(); }}>
                  <input value={draft} maxLength={MAX_TEXT} onChange={(e) => setDraft(e.target.value)}
                    placeholder={t("textPlaceholder")} aria-label={t("textPlaceholder")} enterKeyHint="send" />
                  <button type="submit" className="primary" disabled={!draft.trim()}>{t("send")}</button>
                </form>
                {note && <div className="chat-note" role="alert">{note}</div>}
                {chat && <p className="chat-logged">🗂️ {t("chatLogged")}</p>}
              </>
            )}
          </section>
        </div>
      )}
      {terms && (
        <ChatTermsModal room={room} onAccept={() => { setTerms(false); setOpen(true); }} onClose={() => setTerms(false)}
          onRead={() => { setTerms(false); setLegal("terms"); }} onPrivacy={() => { setTerms(false); setLegal("privacy"); }}
          onCommunity={() => { setTerms(false); setLegal("community"); }} />
      )}
      {legal && <LegalOverlay kind={legal} onClose={() => setLegal(null)} />}
    </>
  );
}
