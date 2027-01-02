import { AdButton } from "./AdButton";
import { OnlineCount } from "./OnlineCount";
import { PUSH_ON, WEB_PUSH_ON, askWebPush, webPushPermission } from "../push";
import { W101Icon } from "./BrandLogo";
import { PhotoCrop } from "./PhotoCrop";
import { appStoreUrl, markRated, openStoreReview, playUrl } from "../rate";
import { loadSettings, saveSettings, type Settings } from "../storage";

/** Ayarlar oyun içinden (masadaki profil kartı) değişince uygulamaya haber verilir. */
export const SETTINGS_EVENT = "wordokey:settings";
import { blockedList, deleteAccount, unblockPlayer } from "../online/social";
import { CLOUD } from "../online/cloud";
import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent } from "react";
import { chatBlockNote } from "../chatFilter";
import type { GameState } from "../game/engine";
import { handWinsOf, totals } from "../game/engine";
import { COLORS, type Tile } from "../game/tiles";
import { errorText, formatNumber, t } from "../i18n";
import { duelRate, loadDuelStats, loadStats, myChipsWon, myRate, type PlayerStats } from "../stats";
import { RateCard } from "./RateRing";
import { Chips } from "./Chips";
import { loadAccount } from "../account";
import { rateTier } from "../economy/tables";
import { TileView } from "./TileView";
import { FeedbackDialog } from "./Menu";
import { FriendsPanel, type OnGame } from "./Friends";
import { AsyncGamesModal } from "./AsyncGames";
import { MyGiftsPanel, ProfileGifts, SeatGifts } from "./Gifts";
import { useFitToScreen } from "./fit";

const AVATAR_COLORS = ["#C62828", "#1565C0", "#E09100", "#2E7D32", "#6A1B9A", "#00838F"];
const PHOTO_KEY = "wordokey.avatar";

/** Oyuncunun kendi yüklediği fotoğraf (kameradan ya da galeriden): yalnızca bu cihazda saklanır, sunucuya gönderilmez. */
const UPLOAD_KEY = "wordokey.avatarUpload";

/**
 * Profil resmi: oyuncunun yüklediği fotoğraf; yoksa Facebook ile bağlanan oyuncuda o hesabın resmi;
 * ikisi de yoksa adın baş harfi görünür. "Profil fotoğrafını göster" kapalıysa resim gösterilmez.
 */
export function loadPhoto(): string | null {
  if (loadSettings().showPhoto === false) return null;
  try {
    const up = localStorage.getItem(UPLOAD_KEY);
    if (up?.startsWith("data:image/")) return up;
    if (loadAccount()?.method !== "facebook") return null;
    const p = localStorage.getItem(PHOTO_KEY);
    // Eski sürümde bu anahtarda saklanan resimler (data:) kullanılmaz
    if (p?.startsWith("data:")) { localStorage.removeItem(PHOTO_KEY); return null; }
    return p;
  } catch {
    return null;
  }
}

/** Yüklenen fotoğraf var mı (Kaldır seçeneği için). */
export function hasUploadedPhoto(): boolean {
  try { return !!localStorage.getItem(UPLOAD_KEY); } catch { return false; }
}

export type PhotoResult = "ok" | "bad" | "error";

/** Resmi denetler (cihazda, uygunsuz içerik modeli): "bad" uygunsuz, "error" denetlenemedi. */
export async function checkPhoto(img: HTMLCanvasElement | HTMLImageElement): Promise<PhotoResult> {
  try {
    const { isInappropriate } = await import("../photocheck");
    return (await isInappropriate(img)) ? "bad" : "ok";
  } catch {
    return "error";
  }
}

/** Seçilen dosyayı resim olarak açar (fotoğrafı ayarla ekranı için). */
export async function loadPhotoFile(file: File): Promise<HTMLImageElement | null> {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
  } catch {
    return null;
  }
}

/**
 * Ayarlanmış fotoğrafı (256 × 384 tuval) uygunsuz içerik denetiminden geçirip cihazda saklar.
 * Uygunsuz ya da denetlenemeyen resim kaydedilmez. Sunucu sınırına (80 KB) sığana dek kalite düşürülür.
 */
export async function savePhotoCanvas(c: HTMLCanvasElement): Promise<PhotoResult> {
  try {
    const verdict = await checkPhoto(c);
    if (verdict !== "ok") return verdict;
    let data = "";
    for (const q of [0.85, 0.75, 0.65, 0.55, 0.45]) {
      data = c.toDataURL("image/jpeg", q);
      if (data.length <= 75_000) break;
    }
    localStorage.setItem(UPLOAD_KEY, data);
    markPhotoChecked(data);
    return "ok";
  } catch {
    return "error";
  }
}

/** Denetimden geçmiş fotoğrafın imzası (eski sürümde denetimsiz yüklenenler bir kez denetlenir). */
const CHECKED_KEY = "wordokey.avatarChecked";
const photoSig = (data: string) => `${data.length}:${data.slice(-48)}`;
function markPhotoChecked(data: string) {
  try { localStorage.setItem(CHECKED_KEY, photoSig(data)); } catch { /* depolama yok */ }
}

/**
 * Cihazdaki yüklenmiş fotoğraf denetlenmemişse (eski sürüm) denetler; uygunsuzsa siler.
 * Döner: fotoğraf kullanılabilir mi.
 */
export async function ensurePhotoChecked(): Promise<boolean> {
  let data: string | null = null;
  try { data = localStorage.getItem(UPLOAD_KEY); } catch { return true; }
  if (!data?.startsWith("data:image/")) return true;
  if (localStorage.getItem(CHECKED_KEY) === photoSig(data)) return true;
  const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = data!; }).catch(() => null);
  const v = img ? await checkPhoto(img) : "bad";
  if (v === "ok") { markPhotoChecked(data); return true; }
  if (v === "bad") { removeUploadedPhoto(); window.dispatchEvent(new CustomEvent(SETTINGS_EVENT)); }
  return false;
}

export function removeUploadedPhoto() {
  try { localStorage.removeItem(UPLOAD_KEY); } catch { /* depolama yok */ }
}

/** Profil kartında fotoğrafın altında "Düzenle": Fotoğraf çek / Galeriden seç / Fotoğrafı kaldır. */
function PhotoEdit({ onChange }: { onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<PhotoResult | null>(null);
  const [busy, setBusy] = useState(false);
  // Seçilen fotoğraf önce "Fotoğrafı ayarla" ekranında çerçeveye yerleştirilir
  const [crop, setCrop] = useState<HTMLImageElement | null>(null);
  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setErr(null);
    const img = await loadPhotoFile(f);
    if (img) setCrop(img); else setErr("error");
  };
  const apply = async (c: HTMLCanvasElement) => {
    setCrop(null);
    setBusy(true); setErr(null);
    const r = await savePhotoCanvas(c);
    setBusy(false);
    if (r === "ok") { setOpen(false); onChange(); } else setErr(r);
  };
  return (
    <>
      <button type="button" className="photo-edit-btn" onClick={() => { setErr(null); setOpen(true); }}>
        <svg viewBox="0 0 24 24" width="1.1em" height="1.1em" aria-hidden><path fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
        {t("photoEdit")}
      </button>
      {open && (
        <div className="photo-sheet-bg" onClick={(e) => { e.stopPropagation(); setOpen(false); }}>
          <div className="photo-sheet" role="dialog" aria-label={t("photoEdit")} onClick={(e) => e.stopPropagation()}>
            <span className="photo-sheet-grip" aria-hidden />
            <label className="photo-sheet-item">
              <svg viewBox="0 0 24 24" aria-hidden><path fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
              {t("photoTake")}
              <input type="file" accept="image/*" capture="user" hidden onChange={(e) => void pick(e)} />
            </label>
            <label className="photo-sheet-item">
              <svg viewBox="0 0 24 24" aria-hidden><rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" /><path fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" d="M3 16l5-5 4 4 3-3 6 6" /><circle cx="16" cy="9" r="1.5" fill="currentColor" /></svg>
              {t("photoPick")}
              <input type="file" accept="image/*" hidden onChange={(e) => void pick(e)} />
            </label>
            {hasUploadedPhoto() && (
              <button type="button" className="photo-sheet-item danger" onClick={() => { removeUploadedPhoto(); setOpen(false); onChange(); }}>
                <svg viewBox="0 0 24 24" aria-hidden><path fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" /></svg>
                {t("photoRemove")}
              </button>
            )}
            {busy && <p className="photo-sheet-busy">⏳ {t("photoChecking")}</p>}
            {err && <p className="photo-sheet-err">{t(err === "bad" ? "photoInappropriate" : "photoCheckFailed")}</p>}
            <button type="button" className="photo-sheet-cancel" onClick={() => setOpen(false)}>{t("cancel")}</button>
          </div>
          {crop && <PhotoCrop img={crop} onApply={(c) => void apply(c)} onCancel={() => setCrop(null)} />}
        </div>
      )}
    </>
  );
}

/** Facebook profil resmi: her Facebook girişinde güncellenir. */
export function setFacebookPhoto(url: string | null) {
  try {
    if (url) localStorage.setItem(PHOTO_KEY, url);
    else localStorage.removeItem(PHOTO_KEY);
  } catch {
    /* depolama yok */
  }
}

/** Profil resmi: fotoğraf (sizin için) ya da adın baş harfi. Dokununca profil açılır. */
export function Avatar({ name, seat, size = "md", onClick, photo, rate, tierColor = false }: { name: string; seat: number; size?: "sm" | "md" | "lg"; onClick?: () => void; photo?: string | null; rate?: number | null; tierColor?: boolean }) {
  const pic = photo !== undefined ? photo : seat === 0 ? loadPhoto() : null;
  const letter = ([...name.trim()][0] ?? "?").toLocaleUpperCase();
  // tierColor: profil rengi oyuncunun seviyesinin (masasının) rengi: Çayhane turuncu, Çarli sarı, Fifty Cent mavi, Sosyete kırmızı
  const tier = tierColor && rate != null ? rateTier(rate).tier : null;
  const style = pic ? { backgroundImage: `url(${pic})` } : tier ? { background: tier.color, color: tier.table === "carli" ? "#3b2500" : "#fff" } : { background: AVATAR_COLORS[seat % AVATAR_COLORS.length] };
  const cls = `avatar avatar-${size} ${pic ? "avatar-photo" : ""} ${rate != null ? "avatar-rated" : ""} ${tier ? "avatar-tier" : ""}`;
  // Başarı oranı: avatarın altında, seviyesinin renginde (Çayhane turuncu … Sosyete kırmızı)
  const badge = rate != null ? <span className="avatar-rate" style={{ background: rateTier(rate).tier.color, color: rateTier(rate).tier.table === "usta" ? "#fff" : "#111" }} title={t("stWinRate")}>{rate}</span> : null;
  return onClick ? (
    <button type="button" className={cls} style={style} onClick={onClick} aria-label={t("profileOf", { name }) + (rate != null ? ` · ${t("stWinRate")} %${rate}` : "")}>
      {pic ? "" : letter}{badge}
    </button>
  ) : (
    <span className={cls} style={style} aria-hidden>{pic ? "" : letter}{badge}</span>
  );
}

/** Toplam kazanılan çip: oyuncunun hayatı boyunca masalardan kazandığı çip. */
function TotalChips({ value }: { value: number | null }) {
  return (
    <div className="stat stat-line total-chips">
      <div className="stat-label">{t("stTotalChipsWon")}</div>
      <div className="stat-value">{value == null ? "–" : <Chips amount={value} />}</div>
    </div>
  );
}

function Box({ label, value, cls = "" }: { label: string; value: string | number; cls?: string }) {
  return (
    <div className={`stat ${cls}`}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{typeof value === "number" ? formatNumber(value) : value}</div>
    </div>
  );
}

/** Pasta grafik: oranı renkli dilim olarak gösterir. */
function Pie({ part, total, color }: { part: number; total: number; color: string }) {
  // Halka grafik, ortasında yüzde: oyun yokken boş koyu daire yerine ince halka ve %0 görünür (kullanıcının isteği, 24.12.2026)
  const pct = total ? Math.round((part / total) * 100) : 0;
  const deg = total ? (part / total) * 360 : 0;
  return (
    <div className="pie pie-ring" style={{ background: `conic-gradient(${color} 0deg ${deg}deg, rgba(255,255,255,0.18) ${deg}deg 360deg)` }}>
      <span className="pie-pct">%{pct}</span>
    </div>
  );
}

/** Kelimeyi renkli harf taşlarıyla gösterir. */
/** Kelime taşları (profilde): harflerin altında puan yazmaz. */
function WordTiles({ word }: { word: string }) {
  const tiles: Tile[] = [...word].map((letter, i) => ({ id: -1 - i, letter, color: COLORS[i % COLORS.length] }) as Tile);
  return <div className="word-tiles no-values">{tiles.map((tl) => <TileView key={tl.id} tile={tl} size="sm" />)}</div>;
}


/** Ayrıntılı istatistikler: galibiyet/yenilgi, oynanan oyun, en uzun kelime (puanlar karta işlenmez). */
function StatsDetail({ s }: { s: PlayerStats }) {
  const finished = s.gamesPlayed;
  return (
    <div className="stats-detail">
      <div className="stats-row2">
        <div className="stat stat-pie"><div className="stat-label">{t("stWins")}</div><Pie part={s.gamesWon} total={finished} color="#4CAF50" /><div className="stat-value">{formatNumber(s.gamesWon)}</div></div>
        <div className="stat stat-pie"><div className="stat-label">{t("stLosses")}</div><Pie part={s.gamesLost} total={finished} color="#E53935" /><div className="stat-value">{formatNumber(s.gamesLost)}</div></div>
      </div>
      <Box cls="stat-line" label={t("stFinished")} value={finished} />
      {(() => { const d = loadDuelStats(); return d.played > 0 ? <div className="stat-line duel-line"><W101Icon /> <b>{t("duelStats")}</b>: {t("duelStatLine", { played: d.played, won: d.won, lost: d.lost, drawn: d.drawn, rate: duelRate(d) })}</div> : null; })()}
      {/* Rekor kelime: en uzun kelime kalıcıdır (puan gösterilmez) */}
      <div className="stat stat-hl">
        <div className="stat-label">{t("stLongestWord")}</div>
        {s.longestWord ? <WordTiles word={s.longestWord} /> : <div className="stat-value">–</div>}
      </div>
    </div>
  );
}

/** Sizin profil kartınız: fotoğraf, başarı yüzdesi, özet ve ayrıntılı istatistikler. */
export function MyStatsModal({ name, onClose, onJoin, onFriendGame, settings: settingsProp, onSettings: onSettingsProp, standalone = false, onInvite, onAsyncGame, onTerms, onPrivacy, onCommunity, onAdmin }: { name: string; /** Yönetici paneli (yalnızca sahip / sunucu yöneticisi) */ onAdmin?: () => void; onClose: () => void; /** Kullanım Koşulları, Topluluk Kuralları, Gizlilik (ana menüden profile taşındı) */ onTerms?: () => void; onPrivacy?: () => void; onCommunity?: () => void; onJoin?: (code: string) => void; onFriendGame?: OnGame; settings?: Settings; onSettings?: (s: Settings) => void; standalone?: boolean; onShop?: () => void; onInvite?: () => void; onAsyncGame?: (tableId: string) => void }) {
  // Oyun masasından açılınca ayarlar doğrudan kaydedilir ve uygulamaya olayla bildirilir
  const [localSettings, setLocalSettings] = useState<Settings>(() => settingsProp ?? loadSettings());
  const settings = settingsProp ?? (standalone ? localSettings : undefined);
  const onSettings = onSettingsProp ?? (standalone ? (s: Settings) => { setLocalSettings(s); saveSettings(s); window.dispatchEvent(new CustomEvent(SETTINGS_EVENT)); } : undefined);
  const s = loadStats();
  const [editName, setEditName] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const nameBefore = useRef("");
  const [nameNote, setNameNote] = useState<string | null>(null);
  // Ad kutusu kapanınca: telefon, sosyal medya hesabı, e-posta ya da bağlantı içeren ad kaydedilmez
  const finishName = () => {
    setEditName(false);
    if (!settings || !onSettings) return;
    const note = chatBlockNote(settings.name);
    if (note) { onSettings({ ...settings, name: nameBefore.current }); setNameNote(note); }
  };
  const shown = (settings?.name ?? name) || t("defaultName");
  const [, setPhotoV] = useState(0);
  const photo = settings?.showPhoto === false ? null : loadPhoto();
  const [tab, setTab] = useState<"summary" | "detail" | "friends" | "gifts" | "settings">("summary");
  // Özet, Ayarlar ve İstatistikler aynı boyda pencere (kullanıcının isteği): yalnızca özet ekrana sığdırılır, diğerleri içinde kayar
  const fitRef = useFitToScreen<HTMLDivElement>(tab === "summary" ? 0.55 : 1, tab);
  // Profil (özet) sayfası kaydırmasız sığsın: içerik alanından taşarsa sütunlar birlikte küçülür (yatay telefon)
  const sumRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = sumRef.current;
    if (!el) return;
    const kids = () => Array.from(el.children) as HTMLElement[];
    const fit = () => {
      kids().forEach((k) => { k.style.zoom = ""; });
      for (let i = 0, z = 1; i < 3; i++) {
        const over = el.scrollHeight - el.clientHeight;
        if (over <= 1) break;
        z = Math.max(0.6, z * (el.clientHeight / el.scrollHeight) - 0.005);
        kids().forEach((k) => { k.style.zoom = String(z); });
      }
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [tab]);
  const [asyncOpen, setAsyncOpen] = useState(false);
  return (
    <div className="modal-bg" onClick={onClose}>
      {asyncOpen && onAsyncGame && <AsyncGamesModal onClose={() => setAsyncOpen(false)} onOpen={(id) => { onClose(); onAsyncGame(id); }}
        onRematch={onFriendGame && ((uid, nm, g) => { onClose(); onFriendGame({ uid, name: nm, online: false, tableStatus: null }, g, true); })} />}
      <div ref={fitRef} className={`modal profile-modal${tab === "detail" || tab === "settings" ? " profile-detail" : ""}`} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="profile-close" onClick={onClose} aria-label={t("close")}>✕</button>
        <div className="profile-banner">
          <div className="profile-photo">
            <Avatar name={shown} seat={0} size="lg" photo={photo} rate={myRate().rate} />
            {settings && onSettings && <PhotoEdit onChange={() => { setPhotoV((v) => v + 1); window.dispatchEvent(new CustomEvent(SETTINGS_EVENT)); }} />}
          </div>
          {editName && settings && onSettings ? (
            <form className="name-edit" onSubmit={(e) => { e.preventDefault(); finishName(); }}>
              <input autoFocus value={settings.name} maxLength={12} placeholder={t("defaultName")} aria-label={t("yourName")}
                onChange={(e) => onSettings({ ...settings, name: e.target.value })} onBlur={finishName} />
              <button type="submit" className="primary">✓</button>
            </form>
          ) : (
            <button type="button" className="profile-name name-btn" disabled={!settings || !onSettings} onClick={() => { nameBefore.current = settings?.name ?? ""; setNameNote(null); setEditName(true); }} title={t("changeName")}>
              {shown}{settings && onSettings && <span className="name-pen" aria-hidden> ✏️</span>}
            </button>
          )}
          {/* İzle kazan: ana menüden profilin üstüne, adın sağına taşındı (kullanıcının isteği) */}
          {settings && onSettings && !editName && <AdButton />}
          {/* Çevrimiçi oyuncu sayısı: İzle kazan'ın sağında (ana menüden taşındı; kullanıcının isteği, 26.12.2026) */}
          {settings && onSettings && !editName && <OnlineCount />}
          {nameNote && <div className="name-note" role="alert">{nameNote}</div>}
        </div>
        {tab === "settings" && settings && onSettings ? (
          <SettingsPanel settings={settings} onSettings={onSettings} />
        ) : tab === "gifts" ? (
          <MyGiftsPanel />
        ) : tab === "friends" ? (
          <FriendsPanel onJoin={onJoin && ((c) => { onClose(); onJoin(c); })} onGame={onFriendGame && ((f, g, a) => { onClose(); onFriendGame(f, g, a); })} />
        ) : tab === "detail" ? (
          <StatsDetail s={s} />
        ) : (
          <div className="profile-summary" ref={sumRef}>
            {/* Sol sütun: başarı oranı kartı, altında "Arkadaşını davet et" (ana menüden buraya taşındı) */}
            <div className="profile-left">
              {(() => { const me = myRate(); return <RateCard rate={me.rate} won={me.won} played={me.played} />; })()}
              {onInvite && <button type="button" className="leader-btn leader-invite profile-invite" onClick={() => { onClose(); onInvite(); }}>🎁 {t("refBtn")}</button>}
              {CLOUD && onAsyncGame && <button type="button" className="leader-btn profile-async" onClick={() => setAsyncOpen(true)}>{t("asyncGamesBtn")}</button>}
            </div>
            <TotalChips value={myChipsWon()} />
            <ProfileGifts />
            <div className="stats-row2">
              <Box label={t("stWins")} value={s.gamesWon} />
              <Box label={t("stLosses")} value={s.gamesLost} />
            </div>
            <GamesBar s={s} />
          </div>
        )}
        {/* Yasal bağlantılar: Mağaza / Ayarlar satırının üstünde (kullanıcının isteği; ana menüden taşındı) */}
        {onTerms && (
          <div className="legal-links terms-link profile-legal">
            <button type="button" className="link small" onClick={() => { onClose(); onTerms(); }}>{t("termsOnly")}</button>
            <span aria-hidden>·</span>
            {onCommunity && <button type="button" className="link small" onClick={() => { onClose(); onCommunity(); }}>{t("communityLink")}</button>}
            <span aria-hidden>·</span>
            {onPrivacy && <button type="button" className="link small" onClick={() => { onClose(); onPrivacy(); }}>{t("privacyLink")}</button>}
            {onAdmin && <><span aria-hidden>·</span><button type="button" className="link small" onClick={() => { onClose(); onAdmin(); }}>🛡️ Yönetici paneli</button></>}
            {/* "Word Uzay Okey'i Değerlendir": Profil sayfasında, sağda (İstatistikler düğmesinin üstünde; kullanıcının isteği) */}
          </div>
        )}
        {/* Alt düğmeler (kullanıcının isteği, Aralık 2026): solda en başta Profil (özet), adlar değişmez; açık olan sarı.
            "Takip ettiklerim" düğmesi kaldırıldı. Mağaza'nın yerinde "Şikayet / Öneri" (Ayarlar'dan taşındı; mağaza ana menüde). */}
        <div className={`profile-actions ${["three", "four", "five"][1 + (settings && onSettings ? 1 : 0)]}`}>
          <button type="button" className={`profile-summary-btn${tab === "summary" ? " primary" : ""}`} onClick={() => setTab("summary")}>
            👤 {t("profileChip")}
          </button>
          <button type="button" className="profile-feedback-btn" onClick={() => setFeedbackOpen(true)}><svg className="mail-ico" viewBox="0 0 24 18" aria-hidden><rect x="1" y="1" width="22" height="16" rx="2.5" fill="#ffca28" stroke="#c78a00" strokeWidth="1.4" /><path d="M2 2.5 12 10.5 22 2.5" fill="none" stroke="#c78a00" strokeWidth="1.6" strokeLinejoin="round" /></svg> {t("feedback")}</button>
          {settings && onSettings && (
            <button type="button" className={`profile-settings-btn${tab === "settings" ? " primary" : ""}`} onClick={() => setTab("settings")}>
              ⚙️ {t("settingsTitle")}
            </button>
          )}
          <button type="button" className={tab === "gifts" ? "primary" : ""} onClick={() => setTab("gifts")}>
            🎁 {t("myGifts")}
          </button>
          <button type="button" className={tab === "detail" ? "primary" : ""} onClick={() => setTab("detail")}>
            <svg className="stats-ico" viewBox="0 0 24 24" aria-hidden><rect x="1.5" y="1.5" width="21" height="21" rx="2.5" fill="#ffd54f" stroke="#c78a00" strokeWidth="1.3" /><g stroke="#e0a800" strokeWidth="0.8"><path d="M7 2V22" /><path d="M12 2V22" /><path d="M17 2V22" /><path d="M2 7H22" /><path d="M2 12H22" /><path d="M2 17H22" /></g><path d="M4 18 9.5 12.5 13 15 20 6.5" fill="none" stroke="#d32f2f" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg> {t("statistics")}
          </button>
        </div>
        {feedbackOpen && <FeedbackDialog lang={settings?.uiLang ?? loadSettings().uiLang} onClose={() => setFeedbackOpen(false)} />}
      </div>
    </div>
  );
}

/** Profildeki ayarlar: fotoğraf, davetler, ses, bildirimler ve hesabı silme (sohbet masada açılıp kapatılır). */
function SettingsPanel({ settings, onSettings }: { settings: Settings; onSettings: (s: Settings) => void }) {
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [webPerm, setWebPerm] = useState(() => webPushPermission());
  const rows: { key: keyof Settings; label: string; hint: string; on: boolean }[] = [
    { key: "showPhoto", label: t("setShowPhoto"), hint: t("setShowPhotoHint"), on: settings.showPhoto !== false },
    { key: "invites", label: t("setInvites"), hint: t("setInvitesHint"), on: settings.invites !== false },
    { key: "sound", label: t("setSound"), hint: t("setSoundHint"), on: settings.sound },
    { key: "notify", label: t("setNotify"), hint: PUSH_ON ? `${t("setNotifyHint")}. ${t("pushSetHint")}` : t("setNotifyHint"), on: settings.notify !== false },
  ];
  const remove = async () => {
    setBusy(true);
    setErr(null);
    try {
      if (CLOUD) await deleteAccount();
      wipeLocalData();
      location.reload();
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  };
  return (
    <div className="settings-panel">
      {/* Üst sıra: "Hesabını sil" ve yanında "Değerlendir" (Şikayet / Öneri alt düğmelere taşındı) */}
      <div className="settings-top">
        <button type="button" className="delete-account" onClick={() => setAsk(true)}>🗑️ {t("deleteAccount")}</button>
        <RateRow />
      </div>
      {ask && (
        <div className="delete-ask" role="alertdialog" aria-label={t("deleteAccount")}>
          <p><b>⚠️ {t("deleteAccountAsk")}</b></p>
          <p className="muted small">{t("deleteAccountInfo")}</p>
          {err && <p className="login-err">{err}</p>}
          <div className="modal-actions">
            <button type="button" className="danger" disabled={busy} onClick={() => void remove()}>{t("deleteAccountYes")}</button>
            <button type="button" disabled={busy} onClick={() => setAsk(false)}>{t("cancel")}</button>
          </div>
        </div>
      )}
      <div className="settings-head">{t("setGameSection")}</div>
      <ul className="settings-list">
        {rows.map((r) => (
          <li key={r.key}>
            <span className="settings-label">{r.label}<small>{r.hint}</small></span>
            <button type="button" role="switch" aria-checked={r.on} aria-label={r.label} className={`switch ${r.on ? "on" : ""}`}
              onClick={() => onSettings({ ...settings, [r.key]: !r.on })}><i /></button>
          </li>
        ))}
        {/* Web: tarayıcı bildirim izni yalnızca oyuncu dokununca istenir */}
        {WEB_PUSH_ON && settings.notify !== false && webPerm !== "granted" && (
          <li className="web-push-row">
            <span className="settings-label">🔔 {t("webPushAsk")}<small>{webPerm === "denied" ? t("webPushDenied") : t("pushSetHint")}</small></span>
            {webPerm !== "denied" && <button type="button" className="primary web-push-btn" onClick={() => void askWebPush().then((p) => setWebPerm(p))}>{t("webPushAllow")}</button>}
          </li>
        )}
      </ul>
      <BlockedList />
      <p className="muted small app-version">Word Uzay Okey · v {typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__.split(" · ")[0] : ""}</p>
    </div>
  );
}

/** "Word Uzay Okey'i Değerlendir": Google Play / App Store sayfası. */
function RateRow() {
  const [choose, setChoose] = useState(false);
  return (
    <>
      <button type="button" className="rate-row" onClick={() => {
        markRated(); // değerlendiren oyuncuya "Bizi değerlendir" penceresi bir daha çıkmaz
        if (!openStoreReview()) return setChoose(true);
        // Mağaza açılmadıysa (sayfa hâlâ önde) bağlantıları da göster
        setTimeout(() => { if (document.visibilityState === "visible") setChoose(true); }, 1500);
      }}>
        <span className="rate-star" aria-hidden>⭐</span>
        <span className="settings-label">{t("rateTitle")}<small>{t("rateSub")}</small></span>
      </button>
      {choose && (
        <div className="rate-stores">
          <a className="store-btn" href={playUrl} target="_blank" rel="noopener noreferrer">▶ Google Play</a>
          {appStoreUrl
            ? <a className="store-btn" href={appStoreUrl} target="_blank" rel="noopener noreferrer">App Store</a>
            : <span className="store-btn off">App Store · {t("soon")}</span>}
        </div>
      )}
    </>
  );
}

/** Engellenen oyuncular: sunucudan listelenir, engel buradan kaldırılır. */
function BlockedList() {
  const [list, setList] = useState<{ uid: string; name: string }[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = () => blockedList().then((r) => setList(r.blocked), (e) => setErr(errorText(e)));
  useEffect(() => {
    if (CLOUD) void load();
  }, []);
  return (
    <>
      <div className="settings-head">🚫 {t("blockedTitle")}</div>
      <p className="muted small blocked-hint">{t("blockedHint")}</p>
      {!CLOUD ? <p className="muted small">{t("blockedLocal")}</p> : err ? <p className="login-err">{err}</p> : list === null ? <p className="muted small">…</p> : list.length === 0 ? (
        <p className="muted small">{t("blockedEmpty")}</p>
      ) : (
        <ul className="settings-list">
          {list.map((b) => (
            <li key={b.uid}>
              <span className="settings-label">{b.name}</span>
              <button type="button" onClick={() => void unblockPlayer(b.uid).then(load, (e) => setErr(errorText(e)))}>{t("unblock")}</button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Cihazdaki bütün oyun verilerini siler (hesap silinince). */
function wipeLocalData() {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith("wordokey.") || k.startsWith("cinali.")) localStorage.removeItem(k);
    sessionStorage.clear();
  } catch {
    /* depolama kapalı */
  }
}

/** Oynanan oyun cetveli: galibiyet / yenilgi oranlı; beraberlik galibiyettir çubuk (oyundan çıkmak yenilgidir). */
function GamesBar({ s }: { s: PlayerStats }) {
  const total = s.gamesPlayed;
  const parts = [
    { k: "win", n: s.gamesWon, label: t("stWins") },
    { k: "loss", n: s.gamesLost, label: t("stLosses") },
  ];
  return (
    <div className="stat games-bar-box">
      <div className="games-bar-head"><span className="stat-label big-label">{t("stPlayedGames")}</span><b className="games-bar-total">{formatNumber(total)}</b></div>
      <div className="games-bar" role="img" aria-label={parts.map((p) => `${p.label} ${p.n}`).join(", ")}>
        {total === 0 ? <span className="gb-empty" /> : parts.filter((p) => p.n > 0).map((p) => (
          <span key={p.k} className={`gb gb-${p.k}`} style={{ flexGrow: p.n }}>{p.n}</span>
        ))}
      </div>
      <div className="games-bar-legend">
        {parts.map((p) => <span key={p.k}><i className={`gb-dot gb-${p.k}`} />{p.label} {p.n}</span>)}
      </div>
    </div>
  );
}

/** Masadaki bir oyuncunun bu oyundaki istatistikleri. */
export function SeatStatsModal({ state, seat, onClose, onFeed, onFollow, following, onGift, rate, chipsWon, loadGifts, actions }: { state: GameState; seat: number; onClose: () => void; onFeed?: () => void; onFollow?: () => void; following?: boolean; onGift?: () => void; rate?: number | null; chipsWon?: number | null; loadGifts?: () => Promise<{ giftId: string; count: number }[]>; actions?: { key: string; label: string; danger?: boolean; onClick: () => void }[] }) {
  if (seat === 0) return <MyStatsModal name={state.players[0].name} onClose={onClose} standalone />;
  const p = state.players[seat];
  const sums = totals(state);
  const active = state.phase === "draw" || state.phase === "play";
  const score = sums[seat] + (active ? p.points ?? 0 : 0);
  const live = sums.map((v, i) => v + (active ? state.players[i].points ?? 0 : 0));
  const rank = [...live].sort((a, b) => b - a).indexOf(score) + 1;
  const words = state.table.filter((w) => w.owner === seat);
  const fitRef = useFitToScreen<HTMLDivElement>();
  return (
    <div className="modal-bg" onClick={onClose}>
      <div ref={fitRef} className="modal profile-modal seat-profile" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="profile-close" onClick={onClose} aria-label={t("close")}>✕</button>
        <div className="profile-banner">
          <Avatar name={p.name} seat={seat} size="lg" rate={rate} />
          <div className="profile-name">{p.name}</div>
          <div className="muted small">{p.isBot ? t("computerPlayer") : t("thisGame")}</div>
        </div>
        <div className="profile-summary">
          <div className="stat stat-rate">
            <div className="rate-circle">{formatNumber(score)}</div>
            <div className="stat-label big-label">{t("stGameTotal")} · {rank}.</div>
          </div>
          {/* Hayatı boyunca masalardan kazandığı çip (bilgisayar oyuncusunda yok) */}
          <TotalChips value={chipsWon ?? null} />
          {loadGifts && <SeatGifts load={loadGifts} />}
          <div className="stats-row2">
            <Box label={t("stHandsWon")} value={`${handWinsOf(state, seat)} / ${state.results?.length ?? 0}`} />
            <Box label={t("stHandPoints")} value={active ? p.points ?? 0 : "–"} />
          </div>
          <div className="stats-row2">
            <Box label={t("stWordsNow")} value={words.length} />
            <Box label={t("stBestMove")} value={active ? p.bestPlay ?? 0 : "–"} />
          </div>
        </div>
        {onGift && (
          <button type="button" className="gift-btn add-friend-btn" onClick={() => { onClose(); onGift(); }}>🎁 {t("giftSendShort")}</button>
        )}
        {/* "Arkadaş ekle" yerine: oyuncunun Akış profili; takip isteği oradan gönderilir */}
        {(onFeed || onFollow) && (
          <div className="seat-feed-row">
            {onFeed && <button type="button" className="primary add-friend-btn seat-feed-btn" onClick={() => { onClose(); onFeed(); }}>📰 {t("feedSeeProfile")}</button>}
            {onFollow && <button type="button" className={`add-friend-btn seat-follow-btn${following ? " is-on" : ""}`} aria-pressed={!!following} onClick={() => { onClose(); onFollow(); }}>{following ? `✓ ${t("feedFollowingBtn")}` : `➕ ${t("feedFollow")}`}</button>}
          </div>
        )}
        {/* Oyuncu işlemleri (adına ya da avatarına dokununca açılan kartta) */}
        {actions && actions.length > 0 && (
          <div className="seat-actions">
            {actions.map((a) => (
              <button key={a.key} type="button" className={a.danger ? "danger-item" : ""} onClick={() => { onClose(); a.onClick(); }}>{a.label}</button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
