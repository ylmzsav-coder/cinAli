import { useEffect, useState } from "react";
import { errorText, formatNumber, t, uiLang } from "../i18n";
import { CLOUD, call } from "../online/cloud";
import { checkText } from "../feed";
import { loadSettings } from "../storage";
import { isAdult } from "../age";

/** Kök Değeri sayfası: ❤️ Beğen | 💬 Yorum ve herkese açık yorumlar. */
interface Comment { id: string; name: string; text: string; at: number; mine: boolean }
interface Feed { likes: number; comments: number; liked: boolean; admin: boolean; list: Comment[] }

export const WORDNUM_COMMENT_MAX = 1000; // kullanıcının isteği: 200 → 1.000
const LIKE_KEY = "wordokey.wordnumLiked";
const COMMENTS_KEY = "wordokey.wordnumComments";
/** Çevrimdışı yorumlar: sunucu yokken bu cihazda saklanır (Akış'taki gibi; kullanıcının isteği, 25.12.2026). */
function loadLocal(key: string): Comment[] {
  try { const v = JSON.parse(localStorage.getItem(key) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
}
function saveLocal(key: string, list: Comment[]) {
  try { localStorage.setItem(key, JSON.stringify(list)); } catch { /* depolama dolu */ }
}
const CHECK_MSG: Record<string, Parameters<typeof t>[0]> = { empty: "feedErrEmpty", long: "feedErrLong", profane: "feedErrProfane", adult: "err.adultContent", contact: "feedErrContact", link: "feedErrLink" };

/**
 * topic: "" = sayfa; "ev" / "oto" = kartın kendi beğeni ve yorumları. onShare verilirse üçüncü düğme Paylaş
 * (Beğen | Yorum | Paylaş; kullanıcının isteği).
 */
export function WordNumSocial({ topic = "", onShare, shareBusy, shareIcon }: { topic?: string; onShare?: () => void; shareBusy?: boolean; shareIcon?: React.ReactNode } = {}) {
  const likeKey = LIKE_KEY + (topic ? "." + topic : "");
  const [feed, setFeed] = useState<Feed | null>(null);
  // Çevrimdışı (sunucu yokken): beğeni yalnızca bu cihazda işaretlenir
  const [localLiked, setLocalLiked] = useState(() => { try { return localStorage.getItem(likeKey) === "1"; } catch { return false; } });
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const commentsKey = COMMENTS_KEY + (topic ? "." + topic : "");
  const [local, setLocal] = useState<Comment[]>(() => loadLocal(commentsKey));

  const load = () => call<Feed>("wordNumFeed", { topic }).then(setFeed).catch(() => {});
  useEffect(() => { if (CLOUD) void load(); }, []);

  const liked = CLOUD ? !!feed?.liked : localLiked;
  const like = async () => {
    if (!CLOUD) {
      const v = !localLiked;
      setLocalLiked(v);
      try { localStorage.setItem(likeKey, v ? "1" : "0"); } catch { /* yok */ }
      return;
    }
    try {
      const r = await call<{ likes: number; liked: boolean }>("wordNumLike", { on: !liked, topic });
      setFeed((f) => (f ? { ...f, likes: r.likes, liked: r.liked } : f));
    } catch (e) { setMsg(errorText(e)); }
  };
  const send = async () => {
    const v = text.trim();
    if (!v || busy) return;
    if (!CLOUD) {
      const r = checkText(v, WORDNUM_COMMENT_MAX);
      if (r !== "ok") { setMsg(t(CHECK_MSG[r])); return; }
      const next = [...local, { id: Date.now().toString(36), name: loadSettings().name || t("defaultName"), text: v, at: Date.now(), mine: true }];
      setLocal(next); saveLocal(commentsKey, next); setText(""); setMsg(null);
      return;
    }
    setBusy(true); setMsg(null);
    try {
      await call("wordNumComment", { text: v, uiLang: uiLang(), topic });
      setText("");
      await load();
    } catch (e) { setMsg(errorText(e)); }
    setBusy(false);
  };
  const report = async (id: string) => {
    try { await call("wordNumReport", { id, topic }); setMsg(t("wordNumReported")); await load(); } catch (e) { setMsg(errorText(e)); }
  };
  const remove = async (id: string) => {
    if (!CLOUD) { const next = local.filter((c) => c.id !== id); setLocal(next); saveLocal(commentsKey, next); return; }
    try { await call("wordNumDelete", { id, topic }); await load(); } catch (e) { setMsg(errorText(e)); }
  };

  // Beğeni sayısı (Ana akıştaki gibi "Beğen · 1"); çevrimdışı yalnızca bu cihazın beğenisi sayılır
  const likes = CLOUD ? feed?.likes ?? 0 : liked ? 1 : 0;
  // Yorum sayısı her zaman görünür ("Yorum · 0"); çevrimdışı bu cihazdaki yorumlar sayılır
  const comments = CLOUD ? feed?.comments ?? 0 : local.length;
  const view: Feed | null = CLOUD ? feed : { likes, comments, liked, admin: false, list: local };
  return (
    <>
      <div className={`wordnum-social${onShare ? " wordnum-social-3" : ""}`} role="group">
        <button type="button" className={`wordnum-like-btn${liked ? " on" : ""}`} aria-pressed={liked} onClick={() => void like()}>
          {liked ? "❤️" : "🤍"} {liked && !onShare ? t("wordNumLiked") : t("wordNumLike")}{likes > 0 && <span className="wordnum-like-count">{onShare ? " " : " · "}{formatNumber(likes)}</span>}
        </button>
        <button type="button" className={`wordnum-comment-btn${open ? " on" : ""}`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {onShare ? null : "💬 "}{t("wordNumComment")}<span className="wordnum-like-count">{onShare ? " " : " · "}{formatNumber(comments)}</span>
        </button>
        {onShare && <button type="button" className="wordnum-share-btn" disabled={shareBusy} onClick={onShare}>📤 {t("wordNumShare")}{shareIcon}</button>}
      </div>
      {msg && !open && <p className="muted small wordnum-social-msg" role="status">{msg}</p>}
      {open && (
        <section className="wordnum-comments" aria-label={t("wordNumCommentsTitle")}>
          <h3 className="wordnum-h">💬 {t("wordNumCommentsTitle")}</h3>
          {!CLOUD && <p className="muted small">{t("wordNumCommentsLocal")}</p>}
          {(
            <>
              {/* 18 yaşından küçükler yorum yazamaz, okur ve beğenir (kullanıcının kararı, 25.12.2026) */}
              {!isAdult() ? <p className="feed-c-adult">🔞 {t("feedCommentAdultOnly")}</p> : <>
              <div className="wordnum-comment-form">
                <textarea className="wordnum-comment-input" value={text} maxLength={WORDNUM_COMMENT_MAX} rows={2}
                  placeholder={t("wordNumCommentPh")} aria-label={t("wordNumCommentPh")} onChange={(e) => setText(e.target.value)} />
                <button type="button" className="primary wordnum-comment-send" disabled={busy || !text.trim()} onClick={() => void send()} aria-label={t("wordNumSend")} title={t("wordNumSend")}>➤</button>
              </div>
              {/* "Yorumlar herkese açıktır…" yalnızca çevrimiçiyken (çevrimdışı yorumlar yalnızca bu cihazda; kullanıcının isteği, 25.12.2026) */}
              {CLOUD && <p className="muted small">{t("wordNumCommentRules", { n: WORDNUM_COMMENT_MAX })}</p>}
              </>}
              {msg && <p className="wordnum-social-msg" role="status">{msg}</p>}
              {view && !view.list.length && <p className="muted">{t("wordNumNoComments")}</p>}
              <ul className="wordnum-comment-list">
                {view?.list.map((c) => (
                  <li key={c.id} className={c.mine ? "mine" : ""}>
                    <div className="wordnum-comment-head">
                      <b>{c.name}</b>
                      <small className="muted">{new Date(c.at).toLocaleDateString(uiLang())}</small>
                      {CLOUD && !c.mine && <button type="button" className="link small wordnum-report" onClick={() => void report(c.id)} aria-label={t("wordNumReport")}>⚑ {t("wordNumReport")}</button>}
                      {(view.admin || (!CLOUD && c.mine)) && <button type="button" className="link small wordnum-remove" onClick={() => void remove(c.id)}>🗑 {t("wordNumDelete")}</button>}
                    </div>
                    <p>{c.text}</p>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
    </>
  );
}
