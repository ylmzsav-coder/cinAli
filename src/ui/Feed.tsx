/**
 * Akış: 🌍 Genel akış (bütün oyuncular), 👤 Paylaşımlarım (oyuncu kartı ve kendi paylaşımları) ve
 * bir oyuncunun sayfası (adına/fotoğrafına basınca). Paylaşım kutusu (yazı, düello çağrısı, oyun anı),
 * beğeni, yorum, oyun isteği ve şikâyet.
 * Sunucu varsa akış herkese açıktır; yoksa paylaşımlar yalnızca bu cihazda görünür (feed.ts).
 */
import { ExitIcon } from "./ExitIcon";
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { errorText, formatNumber, t, uiLocale } from "../i18n";
import {
  FEED_EVENT, MAX_COMMENT_TEXT, MAX_POST_TEXT, checkText, favoriteLabel, localFeed, myAuthor, shrinkImage,
  type CheckResult, type FeedApi, type FeedAuthor, type FeedPost, type FeedScope, type FollowKind, type PostKind,
  fullTime, timeLabel,
} from "../feed";
import { cloudFeed, profileViews, reportPhoto, revealView, type ProfileView } from "../online/feed";
import { PROFILE_VIEW_PRICE } from "../economy/config";
import { loadStats, myChipsWon } from "../stats";
import { rateTier } from "../economy/tables";
import { loadSettings } from "../storage";
import { Avatar, checkPhoto, loadPhoto } from "./Profile";
import { GameRequestModal, type OnGame } from "./Friends";
import { AsyncGamesModal } from "./AsyncGames";
import { declineInvite, friendsStatus, type TableInvite } from "../online/social";
import { CLOUD, currentUser } from "../online/cloud";
import { setPortraitPage } from "../display";
import { VideoTrim } from "./VideoTrim";
import { Chips } from "./Chips";
import { BrandLogo } from "./BrandLogo";
import { GAME_LINK, shareProfileCard } from "./profileCard";
import { canPostVideo, VIDEO_MIN_GAMES, VIDEO_MIN_RATE } from "../economy/tables";
import { formatDuration, VIDEO_MAX_BYTES, VIDEO_MAX_SEC, VIDEO_PER_DAY, type VideoDraft } from "../video";
import { tierName } from "./RateRing";
import { ImageViewer } from "./ImageViewer";
import { postedSound, preparePostedSound } from "../feedback";

/** Paylaşım ve yorum sahibine yapılan işler: oyun isteği, sayfasını açma, sahiplik. */
interface Ctx {
  api: FeedApi;
  me: FeedAuthor;
  mine: (a: FeedAuthor) => boolean;
  ask: (a: FeedAuthor) => void;
  open: (a: FeedAuthor) => void;
  /** Takipçi / takip listesini aç (uid yoksa kendi listem) */
  follows: (a: FeedAuthor, kind: FollowKind) => void;
  note: (s: string) => void;
  reload: () => void;
  /** Silinen paylaşımı listeden hemen kaldırır */
  drop: (id: string) => void;
  /** Paylaşım yapıldı: ses, "Paylaşıldı" bildirimi, akış yenilenir ve yeni paylaşıma kaydırılır. */
  posted: () => void;
  /** Profilim → Aktif / Biten oyunlarım */
  games: (tab: "active" | "done") => void;
  /** Profilim → Oyun istekleri (bana gelen davetler) */
  requests: () => void;
}

const KIND_ICON: Record<PostKind, string> = { text: "✍️", duel: "⚔️", moment: "🏆", personal: "💬" };
const api: FeedApi = CLOUD ? cloudFeed : localFeed;

function errText(r: CheckResult): string | null {
  if (r === "ok") return null;
  return t(r === "empty" ? "feedErrEmpty" : r === "long" ? "feedErrLong" : r === "profane" ? "feedErrProfane" : r === "adult" ? "err.adultContent" : r === "contact" ? "feedErrContact" : "feedErrLink");
}
const failText = (e: unknown) => ((e as Error)?.message === "full" ? t("feedErrFull") : (e as Error)?.message === "deleteFailed" ? t("feedDeleteFailed") : errorText(e));

/** Paylaşım zamanı: dakikada bir kendiliğinden güncellenir; dokununca tam tarih ve saat. */
function TimeAgo({ at }: { at: number }) {
  const [, tick] = useState(0);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const id = window.setInterval(() => tick((n) => n + 1), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <button type="button" className="feed-time" title={fullTime(at)} onClick={() => setFull((f) => !f)}>
      <time dateTime={new Date(at).toISOString()}>{full ? fullTime(at) : timeLabel(at)}</time>
    </button>
  );
}

/** Oyuncu rozeti: seviye (Çayhane, Çarli …) seviyenin renginde ve başarı oranı. */
function TierBadge({ rate }: { rate: number }) {
  const { tier } = rateTier(rate);
  return <span className="feed-tier" style={{ background: tier.color, color: tier.table === "usta" ? "#fff" : "#111" }}>{tierName(rate)} %{rate}</span>;
}

function AuthorLine({ a, at, ctx, onDelete, onReport }: { a: FeedAuthor; at: number; ctx: Ctx; onDelete?: () => void; onReport?: () => void }) {
  return (
    <div className="feed-author">
      <button type="button" className="feed-author-hit" onClick={() => ctx.open(a)} aria-label={t("profileOf", { name: a.name })}>
        <Avatar name={a.name} seat={0} size="sm" photo={a.photo} />
      </button>
      <div className="feed-author-info">
        <button type="button" className="feed-author-name" onClick={() => ctx.open(a)}>{a.name}</button>
        <div className="feed-author-meta">
          <TierBadge rate={a.rate} />
          {a.favorite && <span className="feed-fav">🎮 {favoriteLabel(a.favorite)}</span>}
          <TimeAgo at={at} />
        </div>
      </div>
      {onDelete && <button type="button" className="feed-del" onClick={onDelete} aria-label={t("feedDelete")} title={t("feedDelete")}>🗑️</button>}
      {onReport && <button type="button" className="feed-del feed-report" onClick={onReport} aria-label={t("feedReport")} title={t("feedReport")}>🚩</button>}
    </div>
  );
}

/** Oyuncu kartındaki fotoğraf: 2 cm × 3 cm dikdörtgen; fotoğraf yoksa baş harf. Altında başarı oranı. */
function CardPhoto({ name, photo, rate }: { name: string; photo: string | null; rate: number }) {
  const letter = ([...name.trim()][0] ?? "?").toLocaleUpperCase();
  const tier = rateTier(rate).tier;
  // Fotoğrafa dokununca tam ekran açılır (iki parmakla büyütme, kaydırma)
  const [zoom, setZoom] = useState(false);
  return (
    <>
      <div className={`feed-card-photo ${photo ? "has-photo" : ""}`} style={photo ? { backgroundImage: `url(${photo})` } : { background: tier.color, color: tier.table === "carli" ? "#3b2500" : "#fff" }}
        aria-hidden={!photo} role={photo ? "button" : undefined} aria-label={photo ? name : undefined} onClick={photo ? () => setZoom(true) : undefined}>
        {photo ? "" : letter}
        <span className="feed-card-rate" style={{ background: tier.color, color: tier.table === "usta" ? "#fff" : "#111" }} title={t("stWinRate")}>%{rate}</span>
      </div>
      {zoom && photo && <ImageViewer src={photo} alt={name} onClose={() => setZoom(false)} />}
    </>
  );
}

type Follow = { followers: number; following: number };

/**
 * Takipçi (onu arkadaş listesine ekleyenler) ve takip (kendi listesindekiler). Her zaman görünür:
 * çevrimdışıyken arkadaş listesi olmadığından 0; çevrimiçi sayılar sunucudan gelene dek "–".
 */
function Followers({ n, onOpen }: { n?: Follow; onOpen: (kind: FollowKind) => void }) {
  const show = (v: number | undefined) => (v !== undefined ? formatNumber(v) : CLOUD ? "–" : "0");
  return (
    <div className="feed-followers">
      <button type="button" className="feed-follow-btn feed-follow-followers" onClick={() => onOpen("followers")}><b>{show(n?.followers)}</b> {t("feedFollowers")}</button>
      <button type="button" className="feed-follow-btn feed-follow-following" onClick={() => onOpen("following")}><b>{show(n?.following)}</b> {t("feedFollowing")}</button>
    </div>
  );
}

/** Takipçi / takip listesi: dokunulan oyuncunun akış sayfası açılır. */
function FollowSheet({ who, kind, ctx, onClose }: { who: FeedAuthor; kind: FollowKind; ctx: Ctx; onClose: () => void }) {
  const [list, setList] = useState<FeedAuthor[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    const uid = who.uid ?? ctx.me.uid;
    if (!CLOUD || !uid) { setList([]); return; }
    ctx.api.follows(uid, kind).then(setList, (e) => { setErr(errorText(e)); setList([]); });
  }, [who.uid, kind]); // eslint-disable-line react-hooks/exhaustive-deps
  const title = `${who.name} · ${t(kind === "followers" ? "feedFollowers" : "feedFollowing")}`;
  return (
    <div className="modal-bg feed-follow-bg" onClick={(e) => { e.stopPropagation(); onClose(); }}>
      <div className="modal feed-follow-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="feed-follow-top">
          <h3>{title}</h3>
          <button type="button" className="profile-close" onClick={onClose} aria-label={t("close")}>✕</button>
        </div>
        {err && <p className="feed-err">{err}</p>}
        <div className="feed-follow-list">
          {list === null ? <p className="muted">…</p>
            : list.length === 0 ? <p className="feed-empty muted">{t(CLOUD ? "feedFollowEmpty" : "feedFollowOffline")}</p>
            : list.map((p) => (
              <button key={p.uid} type="button" className="feed-follow-row" onClick={() => { onClose(); ctx.open(p); }}>
                <Avatar name={p.name} seat={1} size="sm" photo={p.photo} />
                <span className="feed-follow-name">{p.name}</span>
                <TierBadge rate={p.rate} />
              </button>
            ))}
        </div>
      </div>
    </div>
  );
}

/** Gizli ziyaretçinin bulanık resmi: gerçek fotoğraf gönderilmez, anahtara göre renkli bir bulanıklık. */
function BlurFace({ seed }: { seed: string }) {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) % 360;
  return <span className="feed-views-blur" style={{ background: `radial-gradient(circle at 50% 38%, hsl(${(h + 30) % 360} 35% 70%) 0 26%, transparent 27%), radial-gradient(circle at 50% 105%, hsl(${h} 30% 45%) 0 45%, transparent 46%), hsl(${(h + 180) % 360} 20% 55%)` }} aria-hidden />;
}

/** Profiline bakanlar: önce gizli (bulanık resim, "?"); 👁️ ile 100 çip karşılığında adı ve fotoğrafı açılır. */
function ViewsSheet({ ctx, onClose }: { ctx: Ctx; onClose: () => void }) {
  const [sort, setSort] = useState<"recent" | "most">("recent");
  const [data, setData] = useState<{ list: ProfileView[]; total: number; price: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    if (!CLOUD) { setData({ list: [], total: 0, price: PROFILE_VIEW_PRICE }); return; }
    setData(null);
    profileViews(sort).then(setData, (e) => { setErr(errorText(e)); setData({ list: [], total: 0, price: PROFILE_VIEW_PRICE }); });
  }, [sort]);
  const price = data?.price ?? PROFILE_VIEW_PRICE;
  const reveal = async (v: ProfileView) => {
    if (busy || !confirm(t("feedViewsRevealAsk", { n: formatNumber(price) }))) return;
    setBusy(v.key); setErr(null);
    try {
      const { author } = await revealView(v.key);
      setData((d) => (d ? { ...d, list: d.list.map((x) => (x.key === v.key ? { ...x, revealed: true, author } : x)) } : d));
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(null);
    }
  };
  const now = Date.now();
  return (
    <div className="modal-bg feed-follow-bg" onClick={(e) => { e.stopPropagation(); onClose(); }}>
      <div className="modal feed-follow-modal feed-views-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t("feedViews")}>
        <div className="feed-follow-top">
          <div>
            <h3>👁️ {t("feedViews")}</h3>
            {data && CLOUD && <div className="muted small feed-views-total">{t("feedViewsTotal", { n: formatNumber(data.total) })}</div>}
          </div>
          <button type="button" className="profile-close" onClick={onClose} aria-label={t("close")}>✕</button>
        </div>
        <div className="feed-views-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={sort === "recent"} className={sort === "recent" ? "primary" : ""} onClick={() => setSort("recent")}>{t("feedViewsRecent")}</button>
          <button type="button" role="tab" aria-selected={sort === "most"} className={sort === "most" ? "primary" : ""} onClick={() => setSort("most")}>{t("feedViewsMost")}</button>
        </div>
        {CLOUD && <p className="muted small feed-views-hint">{t("feedViewsHint", { n: formatNumber(price) })}</p>}
        {err && <p className="feed-err">{err}</p>}
        <div className="feed-follow-list">
          {data === null ? <p className="muted">…</p>
            : data.list.length === 0 ? <p className="feed-empty muted">{t(CLOUD ? "feedViewsEmpty" : "feedViewsOffline")}</p>
            : data.list.map((v) => {
              const a = v.revealed ? v.author : undefined;
              const meta = (
                <span className="feed-views-meta">
                  <span className={a ? "feed-views-count" : "feed-views-count hidden"}>{t("feedViewsCount", { n: formatNumber(v.count) })}</span>
                  <span className="muted small">{timeLabel(v.last, now)}</span>
                </span>
              );
              return a ? (
                <button key={v.key} type="button" className="feed-follow-row feed-views-row" onClick={() => { onClose(); ctx.open(a); }}>
                  <Avatar name={a.name} seat={1} size="sm" photo={a.photo} />
                  <span className="feed-views-info"><span className="feed-follow-name">{a.name}</span>{meta}</span>
                  <span className="feed-views-go" aria-hidden>›</span>
                </button>
              ) : (
                <div key={v.key} className="feed-follow-row feed-views-row is-hidden">
                  <BlurFace seed={v.key} />
                  <span className="feed-views-info"><span className="feed-follow-name">?</span>{meta}</span>
                  <button type="button" className="feed-views-eye" disabled={!!busy} onClick={() => void reveal(v)} aria-label={t("feedViewsRevealAsk", { n: price })}>
                    👁️ <Chips amount={price} />
                  </button>
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}

/** Paylaşımlarım: oyuncunun kendi kartı. */
function MeHeader({ me, ctx, followers, views }: { me: FeedAuthor; ctx: Ctx; followers?: Follow; views?: number }) {
  const s = loadStats();
  const [viewsOpen, setViewsOpen] = useState(false);
  const since = new Date(s.since).toLocaleDateString(uiLocale(), { month: "long", year: "numeric" });
  return (
    <div className="feed-me">
      {/* Ad en üstte, fotoğraf ve bilgiler altında */}
      {/* Kendi kartımın çatısı: adım yerine oyunun renkli logosu (açılış ekranındaki gibi:
          tek satırda WORD UZAY, altında OKEY) */}
      <div className="feed-me-brand"><BrandLogo /></div>
      {/* Profil sahibinin adı: logonun altında, fotoğrafın üstünde (eski yerinde; kullanıcının isteğiyle geri geldi) */}
      {/* Ad solda, Takipçiler / Takip aynı satırda en sağda (kullanıcının isteği) */}
      <div className="feed-me-top">
        <div className="feed-me-name">{me.name}</div>
        <Followers n={followers} onOpen={(k) => ctx.follows(me, k)} />
      </div>
      {/* Fotoğrafın alt kenarı Katılma satırının alt çizgisiyle aynı hizada (kullanıcının isteği) */}
      <div className="feed-me-body is-me">
      <CardPhoto name={me.name} photo={me.photo} rate={me.rate} />
      <div className="feed-me-info">
        <div className="feed-me-rows">
          <div><span>🏅 {t("feedLevel")}</span><TierBadge rate={me.rate} /></div>
          <div><span>🎮 {t("feedFavorite")}</span><b>{favoriteLabel(me.favorite) ?? "–"}</b></div>
          <div><span>🏆 {t("stWins")} / {t("stLosses")}</span><b>{formatNumber(s.gamesWon)} / {formatNumber(s.gamesLost)}</b></div>
          {/* Bugüne kadar masalardan kazandığı çip (kullanıcının isteği: Katılma'nın üstünde) */}
          <div><span>💰 {t("feedChipsWon")}</span><b><Chips amount={myChipsWon()} /></b></div>
          <div><span>📅 {t("feedSince")}</span><b>{since}</b></div>
        </div>
      </div>
      </div>
      {/* Kartın altında, kart genişliğinde (kullanıcının isteğiyle): Profiline bakanlar (kimin baktığı gizli,
          çiple açılır) ve altında Profilini paylaş (kart resmi ve oyunun adresi sosyal medyada paylaşılır) */}
      {/* Sıra (kullanıcının isteği): en üstte yan yana Aktif / Biten oyunlarım, altında Oyun istekleri, sonra Profiline bakanlar ve Profilini paylaş */}
      <div className="feed-games-row">
        <button type="button" className="feed-games-btn feed-games-active" onClick={() => ctx.games("active")}>{t("asyncGamesBtn")}</button>
        <button type="button" className="feed-games-btn feed-games-done" onClick={() => ctx.games("done")}>{t("feedGamesDone")}</button>
      </div>
      {/* Altında tam genişlik: Oyun istekleri */}
      <button type="button" className="feed-games-btn feed-reqs-btn" onClick={ctx.requests}>{t("feedReqsBtn")}</button>
      <button type="button" className="feed-views-btn" onClick={() => setViewsOpen(true)}>
        👁️ {t("feedViews")} <b>{views !== undefined ? formatNumber(views) : CLOUD ? "–" : "0"}</b>
      </button>
      <button type="button" className="feed-share-profile" onClick={() => void shareMyProfile(me, followers, ctx.note)}>🔗 {t("feedShareProfile")}</button>
      {viewsOpen && <ViewsSheet ctx={ctx} onClose={() => setViewsOpen(false)} />}
    </div>
  );
}

/** Profilim → Oyun istekleri: bana gelen oyun / masa davetleri (Kabul et → masaya geç, Reddet). */
function GameRequestsSheet({ onClose, onJoin }: { onClose: () => void; onJoin: (code: string) => void }) {
  const [list, setList] = useState<TableInvite[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = () => void friendsStatus().then((r) => setList(r.invites ?? []), (e) => { setErr(errorText(e)); setList([]); });
  useEffect(load, []);
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal feed-reqs-modal" role="dialog" aria-label={t("feedReqsBtn")} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="profile-close" onClick={onClose} aria-label={t("close")}>✕</button>
        <h3>{t("feedReqsBtn")}</h3>
        {err && <p className="toast error-toast">{err}</p>}
        {list === null ? <p className="muted">{t("connecting")}</p>
          : list.length === 0 ? <p className="muted">{t("feedReqsEmpty")}</p>
          : list.map((v) => (
            <div key={v.tableId} className="friend-row invite-row">
              <span className="friend-name">
                {v.name}
                <small className="muted">{v.async ? t("asyncBadge") : t("inviteTable")}</small>
              </span>
              <button type="button" className="primary small-btn" onClick={() => onJoin(v.code)}>{t("inviteAccept")}</button>
              <button type="button" className="small-btn" onClick={() => void declineInvite(v.tableId).then(load)}>{t("decline")}</button>
            </div>
          ))}
      </div>
    </div>
  );
}

/** Bir oyuncunun sayfası: paylaşımındaki bilgilerle kartı ve oyun isteği düğmesi. */
function PlayerHeader({ a, ctx, followers, iFollow, onFollow, chipsWon }: { a: FeedAuthor; ctx: Ctx; followers?: Follow; iFollow?: boolean; onFollow: () => void; chipsWon?: number }) {
  return (
    <div className="feed-me">
      {/* Ad en üstte, fotoğraf ve bilgiler altında */}
      <div className="feed-me-top">
        <div className="feed-me-name">{a.name}</div>
        <Followers n={followers} onOpen={(k) => ctx.follows(a, k)} />
      </div>
      <div className="feed-me-body">
      <CardPhoto name={a.name} photo={a.photo} rate={a.rate} />
      <div className="feed-me-info">
        <div className="feed-me-rows">
          <div><span>🏅 {t("feedLevel")}</span><TierBadge rate={a.rate} /></div>
          <div><span>🎮 {t("feedFavorite")}</span><b>{favoriteLabel(a.favorite) ?? "–"}</b></div>
          <div><span>🏆 {t("stWins")} / {t("stLosses")}</span><b>{formatNumber(a.won)} / {formatNumber(Math.max(0, a.played - a.won))}</b></div>
          {chipsWon !== undefined && <div><span>💰 {t("feedChipsWon")}</span><b><Chips amount={chipsWon} /></b></div>}
        </div>
        <div className="feed-player-btns">
          {/* Takip et: takip edilene "… seni takip etmeye başladı" bildirimi gider */}
          <button type="button" className={`feed-follow-toggle ${iFollow ? "is-on" : "primary"}`} aria-pressed={!!iFollow} onClick={onFollow}>
            {iFollow ? `✓ ${t("feedFollowingBtn")}` : `➕ ${t("feedFollow")}`}
          </button>
          <button type="button" className="primary feed-player-req" onClick={() => ctx.ask(a)}>🎮 {t("feedGameReq")}</button>
          {/* Uygunsuz profil fotoğrafı: 3 farklı oyuncu şikâyet edince sunucu kaldırır */}
          {CLOUD && a.photo && a.uid && (
            <button type="button" className="feed-photo-report" onClick={() => {
              if (!confirm(t("feedReportPhotoAsk"))) return;
              void reportPhoto(a.uid!).then(() => ctx.note(t("feedReported")), (x) => ctx.note(failText(x)));
            }}>🚩 {t("feedReportPhoto")}</button>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}

/** Kendi kartımı resim olarak paylaşır (altında oyunun adresi): görenler oyuna davet edilmiş olur. */
async function shareMyProfile(me: FeedAuthor, followers: Follow | undefined, note: (s: string) => void) {
  const s = loadStats();
  const since = new Date(s.since).toLocaleDateString(uiLocale(), { month: "long", year: "numeric" });
  const rows: [string, string][] = [
    [`🎮 ${t("feedFavorite")}`, favoriteLabel(me.favorite) ?? "–"],
    [`🏆 ${t("stWins")} / ${t("stLosses")}`, `${formatNumber(s.gamesWon)} / ${formatNumber(s.gamesLost)}`],
    [`👥 ${t("feedFollowers")} / ${t("feedFollowing")}`, `${formatNumber(followers?.followers ?? 0)} / ${formatNumber(followers?.following ?? 0)}`],
    [`📅 ${t("feedSince")}`, since],
  ];
  const text = `${t("feedShareProfileText")} ${GAME_LINK}`;
  const r = await shareProfileCard({ name: me.name, photo: me.photo, rate: me.rate, tierLabel: tierName(me.rate), rows, invite: t("feedShareProfileText"), footer: "🎮 ylmzsav-coder.github.io/cinAli" }, text, t("feedShareProfile"));
  if (r === "saved") note(t("feedShareProfileSaved"));
}


function Composer({ ctx, draft }: { ctx: Ctx; draft?: { kind: PostKind; image?: string } | null }) {
  const [kind, setKind] = useState<PostKind>(draft?.kind ?? "text");
  const [text, setText] = useState("");
  const [image, setImage] = useState<string | undefined>(draft?.image);
  // Kısa video: seçilince cihazda denetlenir (süre, boyut, kare kare uygunsuz içerik)
  const [video, setVideo] = useState<VideoDraft | null>(null);
  const [vCheck, setVCheck] = useState<string | null>(null);
  const [upload, setUpload] = useState<number | null>(null);
  const vRef = useRef<HTMLInputElement>(null);
  // 15 saniyeden uzun video: önce "Videoyu kırp" ekranı (paylaşılacak 15 saniyelik bölüm seçilir)
  const [trim, setTrim] = useState<{ file: File; duration: number } | null>(null);
  // Video şimdilik yalnızca Sosyete seviyesine açık (sunucu da denetler)
  const videoOk = canPostVideo(ctx.me.won, ctx.me.played);
  const videoErr = (reason: string) => setErr(t(reason === "big" ? "videoTooBig" : reason === "long" ? "videoTooLong" : reason === "bad" ? "videoBad" : reason === "type" ? "videoType" : "videoFailed"));
  const prepareVideo = async (f: File, range?: { start: number; end: number }) => {
    setVCheck(t("videoChecking", { n: 0 }));
    const { inspectVideo } = await import("../video");
    const r = await inspectVideo(f, (phase, n) => setVCheck(t(phase === "shrink" ? "videoShrinking" : "videoChecking", { n })), range);
    setVCheck(null);
    if (r.ok) { setVideo(r.draft); setImage(undefined); return; }
    videoErr(r.reason);
  };
  const pickVideo = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setErr(null);
    setVCheck(t("videoChecking", { n: 0 }));
    const { probeVideo, VIDEO_MAX_SEC: max } = await import("../video");
    const pr = await probeVideo(f);
    if (!pr.ok) { setVCheck(null); videoErr(pr.reason); return; }
    if (pr.duration > max + 0.5) { setVCheck(null); setTrim({ file: f, duration: pr.duration }); return; }
    await prepareVideo(f);
  };
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const placeholder = t(kind === "duel" ? "feedPhDuel" : kind === "moment" ? "feedPhMoment" : kind === "personal" ? "feedPhPersonal" : "feedPhText", { name: ctx.me.name });

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const url = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(f); }).catch(() => "");
    if (!url) return;
    try {
      const small = await shrinkImage(url);
      // Galeriden seçilen resim uygunsuz içerik denetiminden geçer (cihazda)
      setChecking(true);
      const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = small; });
      const v = await checkPhoto(img);
      setChecking(false);
      if (v === "ok") { setImage(small); setVideo(null); setErr(null); } else setErr(t(v === "bad" ? "photoInappropriate" : "photoCheckFailed"));
    } catch {
      setChecking(false);
      setErr(t("feedErrImage"));
    }
  };

  const submit = async () => {
    const e = errText(checkText(text, MAX_POST_TEXT, !!image || !!video));
    if (e) return setErr(e);
    setBusy(true);
    try {
      await ctx.api.post(kind, ctx.me, text, video ? { video } : { image }, (pct) => setUpload(pct));
      setText(""); setImage(undefined); setVideo(null); setErr(null); setKind("text");
      ctx.posted();
    } catch (x) {
      setErr(failText(x));
    } finally {
      setBusy(false);
    }
  };

  // Kullanıcının isteğiyle "Yazıyor" ve "Kart paylaş" düğmeleri kaldırıldı (Aralık 2026): paylaşım her zaman yazı
  // (istenirse resim ya da video eklenir). Eski kart ve özel paylaşımlar akışta yine görünür.
  return (
    <div className="feed-compose">
      <textarea value={text} maxLength={MAX_POST_TEXT} rows={3} placeholder={placeholder} aria-label={placeholder}
        onChange={(e) => { setText(e.target.value); setErr(null); }} />
      {image && (
        <div className="feed-compose-img">
          <img src={image} alt={t("feedImage")} />
          <button type="button" className="feed-img-x" onClick={() => setImage(undefined)} aria-label={t("feedRemoveImage")}>✕</button>
        </div>
      )}
      {video && (
        <div className="feed-compose-img feed-compose-video">
          <img src={video.poster} alt={t("feedVideo")} />
          <span className="feed-video-dur">▶ {formatDuration(video.duration)}</span>
          <button type="button" className="feed-img-x" onClick={() => setVideo(null)} aria-label={t("feedRemoveVideo")}>✕</button>
        </div>
      )}
      {kind === "moment" && !image && !video && <p className="muted small feed-hint">{t("feedMomentHint")}</p>}
      {trim && <VideoTrim file={trim.file} duration={trim.duration} onCancel={() => setTrim(null)} onApply={(range) => { const f = trim.file; setTrim(null); void prepareVideo(f, range); }} />}
      {video && <p className="muted small feed-hint feed-video-rule">🎬 {t("videoRule", { n: VIDEO_PER_DAY, s: VIDEO_MAX_SEC, mb: VIDEO_MAX_BYTES / 1024 / 1024 })}</p>}
      {kind === "personal" && <p className="muted small feed-hint feed-rules">🔞 {t("feedPersonalRules")}</p>}
      {checking && <p className="muted small feed-hint">⏳ {t("photoChecking")}</p>}
      {vCheck && <p className="muted small feed-hint feed-vcheck">⏳ {vCheck}</p>}
      {busy && upload !== null && video && <p className="muted small feed-hint">⬆️ {t("videoUploading", { n: upload })}</p>}
      {err && <p className="feed-err">{err}</p>}
      <div className="feed-compose-bar">
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={pick} />
        <button type="button" onClick={() => fileRef.current?.click()}>🖼️ {t("feedAddImage")}</button>
        <input ref={vRef} type="file" accept="video/mp4,video/webm,video/quicktime,video/*" hidden onChange={pickVideo} />
        <button type="button" className={`feed-add-video${videoOk ? "" : " feed-locked"}`} disabled={!!vCheck || busy}
          onClick={() => (videoOk ? vRef.current?.click() : setErr(t("err.videoSosyeteOnly", { need: VIDEO_MIN_RATE, games: VIDEO_MIN_GAMES, rate: ctx.me.rate, played: ctx.me.played })))}>
          {videoOk ? "🎬" : "🔒"} {t("feedAddVideo")}
        </button>
        <button type="button" className="primary feed-share-btn" disabled={busy || checking || !!vCheck} onClick={submit}>📤 {t("feedShare")}</button>
      </div>
    </div>
  );
}

/** Paylaşımdaki video: önce kapak resmi; dokununca adres alınıp oynatılır (önceden indirilmez). */
function PostVideo({ p, ctx }: { p: FeedPost; ctx: Ctx }) {
  const [src, setSrc] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "missing">("idle");
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => () => { if (src?.startsWith("blob:")) URL.revokeObjectURL(src); }, [src]);
  const removed = !!p.video!.removed;
  const play = async () => {
    setState("loading"); setNote(null);
    try {
      const u = await ctx.api.videoUrl(p);
      if (u) setSrc(u); else setState("missing");
    } catch (e) {
      setState("idle"); setNote(errorText(e));
    }
  };
  if (src) return <video className="feed-video" src={src} poster={p.video!.poster} controls autoPlay playsInline preload="metadata" />;
  return (
    <button type="button" className="feed-video-cover" onClick={() => void play()} disabled={state === "loading" || removed} aria-label={t("feedPlayVideo")}>
      <img src={p.video!.poster} alt={t("feedVideo")} loading="lazy" />
      {!removed && <span className="feed-video-play" aria-hidden>{state === "loading" ? "⏳" : "▶"}</span>}
      <span className="feed-video-dur">{formatDuration(p.video!.duration)}</span>
      {(removed || state === "missing" || note) && <span className="feed-video-missing">{removed ? t("videoRemoved") : note ?? t("videoMissing")}</span>}
    </button>
  );
}

/** Kendi paylaşımımda ve yorumumda her zaman güncel fotoğrafım (paylaşım anındaki değil). */
function fresh(a: FeedAuthor, ctx: Ctx): FeedAuthor {
  return ctx.mine(a) ? { ...a, photo: ctx.me.photo } : a;
}

function PostCard({ p: initial, ctx, isNew = false }: { p: FeedPost; ctx: Ctx; isNew?: boolean }) {
  const [p, setP] = useState(initial);
  // Yeni yapılan paylaşım: görünür olsun diye ona kaydırılır (parlama CSS'te)
  const artRef = useRef<HTMLElement>(null);
  useEffect(() => { if (isNew) artRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }); }, [isNew]);
  const [zoom, setZoom] = useState(false);
  useEffect(() => setP(initial), [initial]);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mine = ctx.mine(p.author);
  const run = async (f: () => Promise<void>, done?: string) => {
    try { await f(); if (done) ctx.note(done); ctx.reload(); } catch (x) { ctx.note(failText(x)); }
  };
  const like = () => {
    const on = !p.liked;
    // Hemen görünsün; sunucu reddederse eski haline döner
    setP({ ...p, liked: on, likes: Math.max(0, p.likes + (on ? 1 : -1)) });
    void ctx.api.like(p.id, on).catch((x) => { setP(p); ctx.note(failText(x)); });
  };
  const send = async () => {
    const e = errText(checkText(text, MAX_COMMENT_TEXT));
    if (e) return setErr(e);
    setBusy(true);
    try { await ctx.api.comment(p.id, ctx.me, text); setText(""); setErr(null); ctx.reload(); } catch (x) { setErr(failText(x)); } finally { setBusy(false); }
  };
  const count = p.commentCount ?? p.comments.length;
  return (
    <article ref={artRef} className={`feed-post feed-${p.kind}${isNew ? " feed-post-new" : ""}`}>
      <AuthorLine a={fresh(p.author, ctx)} at={p.at} ctx={ctx}
        onDelete={mine ? () => {
          if (!confirm(t("feedDeleteAsk"))) return;
          // Silinen paylaşım hemen kaybolur ve "Paylaşım silindi" yazar (kullanıcı silindiğini görsün)
          void ctx.api.remove(p.id).then(() => { ctx.drop(p.id); ctx.note(t("feedDeleted")); ctx.reload(); }, (x) => ctx.note(failText(x)));
        } : undefined}
        onReport={!mine ? () => { if (confirm(t("feedReportAsk"))) void run(() => ctx.api.report(p.id), t("feedReported")); } : undefined} />
      {p.kind !== "text" && <div className="feed-kind-tag">{KIND_ICON[p.kind]} {t(p.kind === "duel" ? "feedKindDuel" : p.kind === "personal" ? "feedKindPersonal" : "feedKindMoment")}</div>}
      {p.text && <p className="feed-text">{p.text}</p>}
      {/* Resme dokununca tam ekran açılır: iki parmakla büyütülür, kaydırılır */}
      {p.image && <img className="feed-img feed-img-open" src={p.image} alt={t("feedImage")} loading="lazy" onClick={() => setZoom(true)} />}
      {zoom && p.image && <ImageViewer src={p.image} alt={t("feedImage")} onClose={() => setZoom(false)} />}
      {p.video && <PostVideo p={p} ctx={ctx} />}
      <div className="feed-actions">
        <button type="button" className={p.liked ? "feed-liked" : ""} onClick={like}>👍 {t("feedLike")}{p.likes ? ` · ${p.likes}` : ""}</button>
        <button type="button" onClick={() => setOpen(!open)}>💬 {t("feedComment")}{count ? ` · ${count}` : ""}</button>
        <button type="button" className="feed-req" onClick={() => ctx.ask(p.author)}>🎮 {t("feedGameReq")}</button>
      </div>
      {(open || p.comments.length > 0) && (
        <div className="feed-comments">
          {p.comments.map((c) => {
            const cMine = ctx.mine(c.author);
            return (
              <div key={c.id} className="feed-c">
                <button type="button" className="feed-author-hit" onClick={() => ctx.open(c.author)} aria-label={t("profileOf", { name: c.author.name })}>
                  <Avatar name={c.author.name} seat={cMine ? 0 : 1} size="sm" photo={cMine ? ctx.me.photo : c.author.photo} />
                </button>
                <div className="feed-c-body">
                  <button type="button" className="feed-author-name" onClick={() => ctx.open(c.author)}>{c.author.name}</button> <TierBadge rate={c.author.rate} />
                  <p>{c.text}</p>
                  <TimeAgo at={c.at} />
                </div>
                <div className="feed-c-tools">
                  <button type="button" className="feed-c-req" onClick={() => ctx.ask(c.author)} title={t("feedGameReq")} aria-label={t("feedGameReq")}>🎮</button>
                  {(cMine || mine) && <button type="button" className="feed-del" onClick={() => void run(() => ctx.api.removeComment(p.id, c.id))} aria-label={t("feedDelete")}>✕</button>}
                  {!cMine && <button type="button" className="feed-del feed-report" onClick={() => { if (confirm(t("feedReportAsk"))) void run(() => ctx.api.report(p.id, c.id), t("feedReported")); }} aria-label={t("feedReport")} title={t("feedReport")}>🚩</button>}
                </div>
              </div>
            );
          })}
          {open && (
            <form className="feed-c-form" onSubmit={(e) => { e.preventDefault(); void send(); }}>
              <input value={text} maxLength={MAX_COMMENT_TEXT} placeholder={t(p.kind === "duel" ? "feedPhDuelReply" : "feedPhComment")} aria-label={t("feedComment")}
                onChange={(e) => { setText(e.target.value); setErr(null); }} />
              <button type="submit" className="primary" disabled={busy}>➤</button>
            </form>
          )}
          {err && <p className="feed-err">{err}</p>}
        </div>
      )}
    </article>
  );
}

type View = { tab: "all" } | { tab: "mine" } | { tab: "player"; a: FeedAuthor; back: "all" | "mine" };

/**
 * Oyun anını Akış sayfasını açmadan doğrudan paylaşır (kullanıcının isteği: oyun sonu sayacı sürsün,
 * oyuncu masadan kopmasın). Hata olursa çağıran gösterir.
 */
export async function shareMomentNow(image: string): Promise<void> {
  const settings = loadSettings();
  const uid = CLOUD ? await currentUser().then((u) => u.uid).catch(() => undefined) : undefined;
  const me = { ...myAuthor(settings.name || t("defaultName"), loadPhoto()), uid };
  await api.post("moment", me, "", { image });
  if (settings.sound !== false) postedSound();
}
export const momentShareError = failText;

/**
 * Akış penceresi. start: açılış sekmesi (ana ekrandan Genel akış, profilden Paylaşımlarım).
 * draft: oyun sonundan gelen ekran görüntüsü (oyun anı).
 */
export function FeedModal({ onClose, draft, onGame, onAsyncGame, onJoin, start = "mine", player }: { onClose: () => void; draft?: { kind: PostKind; image?: string } | null; onGame?: OnGame; onAsyncGame?: (tableId: string) => void; onJoin?: (code: string) => void; start?: "all" | "mine"; player?: FeedAuthor }) {
  const [games, setGames] = useState<"active" | "done" | null>(null);
  const [reqsOpen, setReqsOpen] = useState(false);
  // player: bildirimden gelince doğrudan o oyuncunun sayfası açılır
  const [view, setView] = useState<View>(player ? { tab: "player", a: player, back: "all" } : { tab: start });
  // Akış dikey açılır; kapanınca oyun yeniden yatay
  useEffect(() => { void setPortraitPage(true); return () => { void setPortraitPage(false); }; }, []);
  const [posts, setPosts] = useState<FeedPost[] | null>(null);
  const [more, setMore] = useState<{ more: boolean; next: number }>({ more: false, next: 0 });
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [followers, setFollowers] = useState<Follow | undefined>(undefined);
  const [iFollow, setIFollow] = useState<boolean | undefined>(undefined);
  const [views, setViews] = useState<number | undefined>(undefined);
  const [chipsWon, setChipsWon] = useState<number | undefined>(undefined);
  const followBusy = useRef(false);
  const [ver, setVer] = useState(0);
  const [myUid, setMyUid] = useState<string | null>(null);
  useEffect(() => { if (CLOUD) void currentUser().then((u) => setMyUid(u.uid)).catch(() => {}); }, []);
  const [pick, setPick] = useState<FeedAuthor | null>(null);
  const [follow, setFollow] = useState<{ who: FeedAuthor; kind: FollowKind } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  // Paylaşımdan sonra liste yenilenince yeni paylaşıma kaydırılır ve kısa süre parlatılır
  const justPosted = useRef(false);
  useEffect(() => { preparePostedSound(); }, []);
  const [freshId, setFreshId] = useState<string | null>(null);

  const scope: FeedScope = view.tab === "player" ? { kind: "player", uid: view.a.uid ?? "" } : { kind: view.tab };
  const scopeKey = view.tab === "player" ? `p:${view.a.uid}` : view.tab;
  const load = useCallback(async (before?: number) => {
    try {
      const page = await api.list(scope, before);
      setPosts((cur) => (before && cur ? [...cur, ...page.list] : page.list));
      setMore({ more: page.more, next: page.next });
      // Masadan açılan oyuncu sayfası: eksik bilgiler (fotoğraf, oyun sayısı) son paylaşımından tamamlanır
      if (!before && scope.kind === "player") {
        const fresh = page.list.find((x) => x.author.uid === scope.uid)?.author;
        if (fresh) setView((v) => (v.tab === "player" && v.a.uid === fresh.uid ? { ...v, a: { ...v.a, ...fresh } } : v));
      }
      if (!before) {
        setFollowers(page.followers != null ? { followers: page.followers, following: page.following ?? 0 } : undefined);
        setIFollow(page.iFollow);
        setViews(page.views);
        setChipsWon(page.chipsWon);
      }
      setLoadErr(null);
      if (!before && justPosted.current && page.list[0]) {
        justPosted.current = false;
        setFreshId(page.list[0].id);
        window.setTimeout(() => setFreshId(null), 2600);
      }
    } catch (e) {
      setLoadErr(errorText(e));
      setPosts((cur) => cur ?? []);
    }
  }, [scopeKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setPosts(null); setFollowers(undefined); setIFollow(undefined); void load(); scrollRef.current?.scrollTo(0, 0); }, [load]);
  useEffect(() => { if (ver) void load(); }, [ver]); // eslint-disable-line react-hooks/exhaustive-deps
  // Cihazdaki akış başka bir pencereden (oyun sonu) değişince yenilenir
  useEffect(() => {
    if (CLOUD) return;
    const on = () => setVer((v) => v + 1);
    window.addEventListener(FEED_EVENT, on);
    return () => window.removeEventListener(FEED_EVENT, on);
  }, []);

  const settings = loadSettings();
  const me = { ...myAuthor(settings.name || t("defaultName"), loadPhoto()), uid: myUid ?? undefined };
  // Cihazdaki paylaşımlar (kimliksiz) ve kendi kimliğim: benim paylaşımım
  const mine = (a: FeedAuthor) => !a.uid || a.uid === myUid;
  const ctx: Ctx = {
    api, me, mine,
    note: setNote,
    reload: () => setVer((v) => v + 1),
    drop: (id) => setPosts((cur) => (cur ? cur.filter((x) => x.id !== id) : cur)),
    posted: () => {
      // Kullanıcının isteğiyle "Paylaşıldı" yazısı gösterilmez: paylaşım sesi ve yeni paylaşımın parlaması yeterli
      if (settings.sound !== false) postedSound();
      justPosted.current = true;
      setVer((v) => v + 1);
    },
    ask: (a) => {
      if (mine(a)) return setNote(t("feedReqSelf"));
      if (!CLOUD || !onGame) return setNote(t("feedReqOffline"));
      setPick(a);
    },
    follows: (who, kind) => setFollow({ who, kind }),
    games: (tab) => (CLOUD && onAsyncGame ? setGames(tab) : setNote(t("feedGamesOffline"))),
    requests: () => (CLOUD && onJoin ? setReqsOpen(true) : setNote(t("feedReqsOffline"))),
    open: (a) => {
      if (mine(a)) return setView({ tab: "mine" });
      setView({ tab: "player", a, back: view.tab === "player" ? view.back : view.tab });
    },
  };

  /** Oyuncu sayfasındaki Takip et / Takip ediliyor düğmesi */
  const toggleFollow = async (a: FeedAuthor) => {
    if (!CLOUD || !a.uid) return setNote(t("feedFollowNeedsOnline"));
    if (followBusy.current) return;
    const on = !iFollow;
    if (!on && !confirm(t("feedUnfollowAsk", { name: a.name }))) return;
    followBusy.current = true;
    try {
      await api.follow(a.uid, on);
      setIFollow(on);
      setFollowers((f) => (f ? { ...f, followers: Math.max(0, f.followers + (on ? 1 : -1)) } : f));
      if (on) setNote(t("feedFollowDone", { name: a.name }));
    } catch (e) {
      setNote(failText(e));
    } finally {
      followBusy.current = false;
    }
  };

  return (
    <div className="modal-bg feed-bg" onClick={onClose}>
      <div className="modal feed-modal" onClick={(e) => e.stopPropagation()}>
        <div className="feed-top" ref={topRef}>
          {/* Akış düğmesi: kendi sayfam (paylaşımlarım); Ana akış: herkesin paylaşımları */}
          <button type="button" role="tab" aria-selected={view.tab === "mine"} className={`feed-mine-tab ${view.tab === "mine" ? "primary" : ""}`} onClick={() => setView({ tab: "mine" })}>📰 {t("myProfile")}</button>
          <div className="feed-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={view.tab === "all"} className={view.tab === "all" ? "primary" : ""} onClick={() => setView({ tab: "all" })}>🌍 {t("feedTabAll")}</button>
          </div>
          {/* Çıkış: Akış kapanır, ana menüye (ya da oyun sonu ekranına) dönülür */}
          <button type="button" className="feed-close feed-exit exit-square" onClick={onClose} aria-label={t("exitShort")} title={t("exitShort")}><ExitIcon /></button>
        </div>
        <div className="feed-scroll" ref={scrollRef}>
          {view.tab === "player" && (
            <>
              <button type="button" className="link feed-back" onClick={() => setView({ tab: view.back })}>← {t(view.back === "all" ? "feedTabAll" : "feedTabMine")}</button>
              <PlayerHeader a={view.a} ctx={ctx} followers={followers} iFollow={iFollow} chipsWon={chipsWon} onFollow={() => void toggleFollow(view.a)} />
            </>
          )}
          {view.tab === "all" && (
            <header className="feed-hero">
              <div className="feed-hero-brand">WORD UZAY OKEY</div>
              <div className="feed-hero-title">🌍 {t("feedHeroAll").toLocaleUpperCase(uiLocale())}</div>
            </header>
          )}
          {view.tab === "mine" && <MeHeader me={me} ctx={ctx} followers={followers} views={views} />}
          {!CLOUD && view.tab !== "player" && <p className="feed-offline muted small">🔒 {t(view.tab === "all" ? "feedOfflineAll" : "feedOffline")}</p>}
          {/* Paylaşım yalnızca Akış (kendi sayfam) üzerinden; Ana akışta yalnızca paylaşımlar */}
          {view.tab === "mine" && <Composer ctx={ctx} draft={draft} />}
          {loadErr && <p className="feed-err">{loadErr} <button type="button" className="link" onClick={() => void load()}>{t("retry")}</button></p>}
          {posts === null ? <p className="feed-empty muted">…</p>
            : posts.length === 0 ? <p className="feed-empty muted">{t(view.tab === "player" ? "feedEmptyPlayer" : "feedEmpty")}</p>
            : posts.map((p) => <PostCard key={p.id} p={p} ctx={ctx} isNew={p.id === freshId} />)}
          {posts && more.more && <button type="button" className="feed-more" onClick={() => void load(more.next)}>{t("feedMore")}</button>}
        </div>
        {note && (
          // Bildirim sayfanın üstünde, sekme çubuğunun hemen altında (kullanıcının isteğiyle)
          <div className="feed-note" role="status" style={{ top: (topRef.current?.offsetHeight ?? 56) + 8 }} onClick={() => setNote(null)}>
            <span>{note}</span>
            <button type="button" className="primary" onClick={() => setNote(null)}>{t("close")}</button>
          </div>
        )}
      </div>
      {games && onAsyncGame && (
        <AsyncGamesModal start={games} onClose={() => setGames(null)} onOpen={(id) => { onClose(); onAsyncGame(id); }}
          onRematch={onGame && ((uid, nm, g) => { onClose(); onGame({ uid, name: nm, online: false, tableStatus: null }, g, true); })} />
      )}
      {reqsOpen && onJoin && <GameRequestsSheet onClose={() => setReqsOpen(false)} onJoin={(code) => { onClose(); onJoin(code); }} />}
      {follow && <FollowSheet who={follow.who} kind={follow.kind} ctx={ctx} onClose={() => setFollow(null)} />}
      {pick && onGame && (
        <GameRequestModal name={pick.name} className="feed-req-bg" onClose={() => setPick(null)}
          onPick={(g, w) => { const a = pick; onClose(); onGame({ uid: a.uid!, name: a.name, online: true, tableStatus: null, rate: a.rate }, g, w); }} />
      )}
    </div>
  );
}
