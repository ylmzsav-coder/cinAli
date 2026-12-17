/**
 * Akış sayfası: oyuncunun başlığı (fotoğraf, seviye, oran, favori oyun), paylaşım kutusu
 * (yazı, düello çağrısı, oyun anı) ve paylaşımlar (beğeni, yorum).
 * Sunucu açılana kadar paylaşımlar yalnızca bu cihazda görünür (feed.ts).
 */
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { formatNumber, t, uiLocale } from "../i18n";
import {
  FEED_EVENT, MAX_COMMENT_TEXT, MAX_POST_TEXT, addComment, addPost, checkText, deleteComment, deletePost,
  loadFeed, myAuthor, shrinkImage, toggleLike, type CheckResult, type FeedAuthor, type FeedPost, type PostKind,
} from "../feed";
import { loadStats } from "../stats";
import { rateTier } from "../economy/tables";
import { loadSettings } from "../storage";
import { Avatar, loadPhoto } from "./Profile";
import { gameLabel } from "./Friends";
import { CLOUD, currentUser } from "../online/cloud";
import type { FriendStatus } from "../online/social";
import { GAME_REQUEST_GAMES, ONLINE_GAMES, type GameRequestGame } from "../economy/tables";

type OnGame = (f: FriendStatus, game: GameRequestGame) => void;
/** Oyun isteği: kime (paylaşımın ya da yorumun sahibi) ve sonuç notu. */
type AskGame = (a: FeedAuthor) => void;
import { tierName } from "./RateRing";

const KIND_ICON: Record<PostKind, string> = { text: "✍️", duel: "⚔️", moment: "🏆" };

function errText(r: CheckResult): string | null {
  if (r === "ok") return null;
  return t(r === "empty" ? "feedErrEmpty" : r === "long" ? "feedErrLong" : r === "profane" ? "feedErrProfane" : "feedErrLink");
}

function timeAgo(at: number): string {
  const m = Math.floor((Date.now() - at) / 60000);
  if (m < 1) return t("feedNow");
  if (m < 60) return t("feedMinAgo", { n: m });
  const h = Math.floor(m / 60);
  if (h < 24) return t("feedHourAgo", { n: h });
  return new Date(at).toLocaleDateString(uiLocale(), { day: "numeric", month: "long" });
}

/** Oyuncu rozeti: seviye (Çayhane, Çarli …) seviyenin renginde ve başarı oranı. */
function TierBadge({ rate }: { rate: number }) {
  const { tier } = rateTier(rate);
  return <span className="feed-tier" style={{ background: tier.color, color: tier.table === "usta" ? "#fff" : "#111" }}>{tierName(rate)} %{rate}</span>;
}

function AuthorLine({ a, at, onDelete }: { a: FeedAuthor; at: number; onDelete?: () => void }) {
  return (
    <div className="feed-author">
      <Avatar name={a.name} seat={0} size="sm" photo={a.photo} />
      <div className="feed-author-info">
        <b className="feed-author-name">{a.name}</b>
        <div className="feed-author-meta">
          <TierBadge rate={a.rate} />
          {a.favorite && <span className="feed-fav">🎮 {a.favorite}</span>}
          <span className="feed-time">{timeAgo(at)}</span>
        </div>
      </div>
      {onDelete && <button type="button" className="feed-del" onClick={onDelete} aria-label={t("feedDelete")} title={t("feedDelete")}>🗑️</button>}
    </div>
  );
}

/** Akışın üstü: oyuncunun kendi kartı. */
function MeHeader({ me }: { me: FeedAuthor }) {
  const s = loadStats();
  const since = new Date(s.since).toLocaleDateString(uiLocale(), { month: "long", year: "numeric" });
  return (
    <div className="feed-me">
      <Avatar name={me.name} seat={0} size="lg" photo={me.photo} rate={me.rate} />
      <div className="feed-me-info">
        <div className="feed-me-name">{me.name}</div>
        <div className="feed-me-rows">
          <div><span>🏅 {t("feedLevel")}</span><TierBadge rate={me.rate} /></div>
          <div><span>🎮 {t("feedFavorite")}</span><b>{me.favorite ?? "–"}</b></div>
          <div><span>🏆 {t("stWins")} / {t("stLosses")}</span><b>{formatNumber(s.gamesWon)} / {formatNumber(s.gamesLost)}</b></div>
          <div><span>📅 {t("feedSince")}</span><b>{since}</b></div>
        </div>
      </div>
    </div>
  );
}

function Composer({ me, draft, onPosted }: { me: FeedAuthor; draft?: { kind: PostKind; image?: string } | null; onPosted: () => void }) {
  const [kind, setKind] = useState<PostKind>(draft?.kind ?? "text");
  const [text, setText] = useState("");
  const [image, setImage] = useState<string | undefined>(draft?.image);
  const [err, setErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const placeholder = t(kind === "duel" ? "feedPhDuel" : kind === "moment" ? "feedPhMoment" : "feedPhText", { name: me.name });

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const url = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(f); }).catch(() => "");
    if (!url) return;
    try { setImage(await shrinkImage(url)); } catch { setErr(t("feedErrImage")); }
  };

  const submit = () => {
    const e = errText(checkText(text, MAX_POST_TEXT, !!image));
    if (e) return setErr(e);
    if (!addPost(kind, me, text, image)) return setErr(t("feedErrFull"));
    setText(""); setImage(undefined); setErr(null); setKind("text");
    onPosted();
  };

  return (
    <div className="feed-compose">
      <div className="feed-kinds" role="tablist">
        {(["text", "duel", "moment"] as PostKind[]).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={kind === k} className={kind === k ? "primary" : ""} onClick={() => setKind(k)}>
            {KIND_ICON[k]} {t(k === "text" ? "feedKindText" : k === "duel" ? "feedKindDuel" : "feedKindMoment")}
          </button>
        ))}
      </div>
      <textarea value={text} maxLength={MAX_POST_TEXT} rows={3} placeholder={placeholder} aria-label={placeholder}
        onChange={(e) => { setText(e.target.value); setErr(null); }} />
      {image && (
        <div className="feed-compose-img">
          <img src={image} alt={t("feedImage")} />
          <button type="button" className="feed-img-x" onClick={() => setImage(undefined)} aria-label={t("feedRemoveImage")}>✕</button>
        </div>
      )}
      {kind === "moment" && !image && <p className="muted small feed-hint">{t("feedMomentHint")}</p>}
      {err && <p className="feed-err">{err}</p>}
      <div className="feed-compose-bar">
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={pick} />
        <button type="button" onClick={() => fileRef.current?.click()}>🖼️ {t("feedAddImage")}</button>
        <span className="feed-count muted small">{text.length}/{MAX_POST_TEXT}</span>
        <button type="button" className="primary" onClick={submit}>📤 {t("feedShare")}</button>
      </div>
    </div>
  );
}

function PostCard({ p, me, ask, mine }: { p: FeedPost; me: FeedAuthor; ask: AskGame; mine: (a: FeedAuthor) => boolean }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const send = () => {
    const e = errText(checkText(text, MAX_COMMENT_TEXT));
    if (e) return setErr(e);
    addComment(p.id, me, text);
    setText(""); setErr(null);
  };
  return (
    <article className={`feed-post feed-${p.kind}`}>
      <AuthorLine a={p.author} at={p.at} onDelete={mine(p.author) ? () => { if (confirm(t("feedDeleteAsk"))) deletePost(p.id); } : undefined} />
      {p.kind !== "text" && <div className="feed-kind-tag">{KIND_ICON[p.kind]} {t(p.kind === "duel" ? "feedKindDuel" : "feedKindMoment")}</div>}
      {p.text && <p className="feed-text">{p.text}</p>}
      {p.image && <img className="feed-img" src={p.image} alt={t("feedImage")} loading="lazy" />}
      <div className="feed-actions">
        <button type="button" className={p.liked ? "feed-liked" : ""} onClick={() => toggleLike(p.id)}>👍 {t("feedLike")}{p.likes ? ` · ${p.likes}` : ""}</button>
        <button type="button" onClick={() => setOpen(!open)}>💬 {t("feedComment")}{p.comments.length ? ` · ${p.comments.length}` : ""}</button>
        <button type="button" className="feed-req" onClick={() => ask(p.author)}>🎮 {t("feedGameReq")}</button>
      </div>
      {(open || p.comments.length > 0) && (
        <div className="feed-comments">
          {p.comments.map((c) => (
            <div key={c.id} className="feed-c">
              <Avatar name={c.author.name} seat={0} size="sm" photo={c.author.photo} />
              <div className="feed-c-body">
                <b>{c.author.name}</b> <TierBadge rate={c.author.rate} />
                <p>{c.text}</p>
                <span className="feed-time">{timeAgo(c.at)}</span>
              </div>
              <div className="feed-c-tools">
                <button type="button" className="feed-c-req" onClick={() => ask(c.author)} title={t("feedGameReq")} aria-label={t("feedGameReq")}>🎮</button>
                {(mine(c.author) || mine(p.author)) && <button type="button" className="feed-del" onClick={() => deleteComment(p.id, c.id)} aria-label={t("feedDelete")}>✕</button>}
              </div>
            </div>
          ))}
          {open && (
            <form className="feed-c-form" onSubmit={(e) => { e.preventDefault(); send(); }}>
              <input value={text} maxLength={MAX_COMMENT_TEXT} placeholder={t(p.kind === "duel" ? "feedPhDuelReply" : "feedPhComment")} aria-label={t("feedComment")}
                onChange={(e) => { setText(e.target.value); setErr(null); }} />
              <button type="submit" className="primary">➤</button>
            </form>
          )}
          {err && <p className="feed-err">{err}</p>}
        </div>
      )}
    </article>
  );
}

/** Akış penceresi. draft: oyun sonundan gelen ekran görüntüsü (oyun anı). */
export function FeedModal({ onClose, draft, onGame }: { onClose: () => void; draft?: { kind: PostKind; image?: string } | null; onGame?: OnGame }) {
  const [posts, setPosts] = useState<FeedPost[]>(() => loadFeed());
  useEffect(() => {
    const on = () => setPosts(loadFeed());
    window.addEventListener(FEED_EVENT, on);
    return () => window.removeEventListener(FEED_EVENT, on);
  }, []);
  // Kendi kimliğim (çevrimiçiyken): kendi paylaşımıma ve yorumuma istek atılmaz
  const [myUid, setMyUid] = useState<string | null>(null);
  useEffect(() => { if (CLOUD) void currentUser().then((u) => setMyUid(u.uid)).catch(() => {}); }, []);
  const [pick, setPick] = useState<FeedAuthor | null>(null);
  const [note, setNote] = useState<string | null>(null);
  // Cihazdaki paylaşımlar (kimliksiz) ve kendi kimliğim: benim paylaşımım
  const mine = (a: FeedAuthor) => !a.uid || a.uid === myUid;
  const ask: AskGame = (a) => {
    if (mine(a)) return setNote(t("feedReqSelf"));
    if (!CLOUD || !onGame) return setNote(t("feedReqOffline"));
    setPick(a);
  };
  const settings = loadSettings();
  const me = myAuthor(settings.name || t("defaultName"), loadPhoto());
  return (
    <div className="modal-bg feed-bg" onClick={onClose}>
      <div className="modal feed-modal" onClick={(e) => e.stopPropagation()}>
        <div className="feed-top">
          <h3>📰 {t("feedTitle")}</h3>
          <button type="button" className="profile-close feed-close" onClick={onClose} aria-label={t("close")}>✕</button>
        </div>
        <div className="feed-scroll">
          <MeHeader me={me} />
          <p className="feed-offline muted small">🔒 {t("feedOffline")}</p>
          <Composer me={me} draft={draft} onPosted={() => setPosts(loadFeed())} />
          {posts.length === 0 ? <p className="feed-empty muted">{t("feedEmpty")}</p> : posts.map((p) => <PostCard key={p.id} p={p} me={me} ask={ask} mine={mine} />)}
        </div>
        {note && (
          <div className="feed-note" role="status" onClick={() => setNote(null)}>
            <span>{note}</span>
            <button type="button" className="primary" onClick={() => setNote(null)}>{t("close")}</button>
          </div>
        )}
      </div>
      {pick && onGame && (
        <div className="modal-bg game-req-bg feed-req-bg" onClick={(e) => { e.stopPropagation(); setPick(null); }}>
          <div className="modal game-req-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t("gameRequestTitle", { name: pick.name })}>
            <h3>{t("gameRequestTitle", { name: pick.name })}</h3>
            <div className="game-req-list">
              {GAME_REQUEST_GAMES.map((g) => {
                const live = ONLINE_GAMES.includes(g);
                return (
                  <button key={g} type="button" className={`big game-req-${g} ${live ? "primary" : ""}`} disabled={!live}
                    onClick={() => { const a = pick; setPick(null); onClose(); onGame({ uid: a.uid!, name: a.name, online: true, tableStatus: null, rate: a.rate }, g); }}>
                    <span>{gameLabel(g)}</span>
                    {!live && <small className="game-req-soon">{t("gameRequestSoon")}</small>}
                  </button>
                );
              })}
            </div>
            <button type="button" className="link" onClick={() => setPick(null)}>{t("cancel")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
