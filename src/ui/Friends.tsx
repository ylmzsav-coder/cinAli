import { useEffect, useState } from "react";
import { errorText, t } from "../i18n";
import { CLOUD } from "../online/cloud";
import { type FriendRequest, type FriendStatus, type TableInvite, declineInvite, friendsStatus, removeFriend, respondFriendRequest } from "../online/social";
import { Avatar } from "./Profile";
import { GAME_REQUEST_GAMES, LOCAL_REQUEST_GAMES, ONLINE_GAMES, type GameRequestGame, rateTier, sameTier } from "../economy/tables";
import { tierName } from "./RateRing";
import { NumOkeyIcon } from "./NumOkey";
import { TavlaHubIcon } from "./Tavla";
import { BatakHubIcon } from "./Batak";

/** Kırmızı güneş (Çiftetelli): özgün SVG. */
const RedSun = () => (
  <svg className="game-ico" viewBox="0 0 32 32" aria-hidden="true">
    <g stroke="#e53935" strokeWidth="2.6" strokeLinecap="round">
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i * Math.PI) / 4;
        return <line key={i} x1={16 + Math.cos(a) * 10.5} y1={16 + Math.sin(a) * 10.5} x2={16 + Math.cos(a) * 14.5} y2={16 + Math.sin(a) * 14.5} />;
      })}
    </g>
    <circle cx="16" cy="16" r="8" fill="#e53935" stroke="#b71c1c" strokeWidth="1.2" />
  </svg>
);
/** Dünya (Uzay): özgün SVG. */
const Earth = () => (
  <svg className="game-ico" viewBox="0 0 32 32" aria-hidden="true">
    <circle cx="16" cy="16" r="14" fill="#1e88e5" stroke="#0d47a1" strokeWidth="1.2" />
    <path d="M8 9c3-2 6-1 7 1s-1 4 1 5 3 3 1 5-5 1-6-1-3-2-4-4 0-4 1-6z" fill="#43a047" />
    <path d="M20 6c3 1 6 4 7 7-2 0-3-1-4 0s0 3-2 3-3-2-2-4-2-4 1-6z" fill="#43a047" />
    <path d="M21 21c2-1 4 0 4 1s-2 3-4 3-2-3 0-4z" fill="#43a047" />
  </svg>
);
/** Word Okey: renkli ABC (yeşil, mavi, kırmızı). */
const Abc = () => (
  <span className="game-abc" aria-hidden="true"><b style={{ color: "#2e9d3a" }}>A</b><b style={{ color: "#1e6fd9" }}>B</b><b style={{ color: "#e53935" }}>C</b></span>
);

/** Oyun isteği penceresindeki oyun adları (simge + ad). */
export const gameLabel = (g: GameRequestGame | "w101") => // "w101": süren eski Word 101 oyunları için
  g === "okey" ? <><Abc /> Word Okey</>
  : g === "w101" ? <>🎯 Word 101</>
  : g === "uzay" ? <><Earth /> {t("spaceTitle")}</>
  : g === "pisti" ? <><span className="game-ico pisti-ico" aria-hidden>🂡</span> {t("pistiTitle")}</>
  : g === "tavla" ? <><TavlaHubIcon /> {t("tavlaTitle")}</>
  : g === "batak" ? <><BatakHubIcon /> {t("batakTitle")}</>
  : g === "numokey" ? <><NumOkeyIcon mode="okey" /> {t("okTitle")}</>
  : g === "okey101" ? <><NumOkeyIcon mode="101" /> {t("ok101Title")}</>
  : <><RedSun /> {t("ciftetelliButton")}</>;

/** Oyun isteği: oyun seçilir; async = bekleyen oyun (hamle 36 saat). */
export type OnGame = (f: FriendStatus, game: GameRequestGame, async?: boolean) => void;

/**
 * Oyun isteği penceresi: önce oyun biçimi (canlı / bekleyen), sonra oyun seçilir.
 * Arkadaş çevrimdışıysa yalnızca bekleyen oyun gönderilebilir (online === false).
 */
export function GameRequestModal({ name, online, onPick, onClose, className = "" }: { name: string; online?: boolean; onPick: (g: GameRequestGame, async: boolean) => void; onClose: () => void; className?: string }) {
  const [wait, setWait] = useState(online === false);
  return (
    <div className={`modal-bg game-req-bg ${className}`} onClick={(e) => { e.stopPropagation(); onClose(); }}>
      <div className="modal game-req-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t("gameRequestTitle", { name })}>
        <h3>{t("gameRequestTitle", { name })}</h3>
        <div className="game-req-mode" role="radiogroup">
          <button type="button" role="radio" aria-checked={!wait} className={`game-req-live ${!wait ? "on" : ""}`} disabled={online === false} onClick={() => setWait(false)}>
            <b>{t("asyncModeLive")}</b><small>{t("asyncModeLiveHint")}</small>
          </button>
          <button type="button" role="radio" aria-checked={wait} className={`game-req-wait ${wait ? "on" : ""}`} onClick={() => setWait(true)}>
            <b>{t("asyncModeWait")}</b><small>{t("asyncModeWaitHint")}</small>
          </button>
        </div>
        {online === false && <p className="muted small">{t("asyncLiveNeedsOnline")}</p>}
        <div className="game-req-list">
          {GAME_REQUEST_GAMES.map((g) => {
            // Batak 4 kişilik: bekleyen oyun (36 saatlik hamle) olmaz, yalnızca canlı oynanır
            const liveOnly = wait && g === "batak";
            const live = (ONLINE_GAMES.includes(g) || LOCAL_REQUEST_GAMES.includes(g)) && !liveOnly;
            return (
              <button key={g} type="button" className={`big game-req-${g} ${live ? "primary" : ""}`} disabled={!live}
                onClick={() => { onClose(); onPick(g, wait); }}>
                <span>{gameLabel(g)}</span>
                {!live && <small className="game-req-soon">{t(liveOnly ? "asyncModeLive" : "gameRequestSoon")}</small>}
              </button>
            );
          })}
        </div>
        <button type="button" className="link" onClick={onClose}>{t("cancel")}</button>
      </div>
    </div>
  );
}

/**
 * Profildeki arkadaş listesi: bekleyen istekler, çevrimiçi durum ve masada
 * oynayan arkadaşın masasını izleme.
 */
export function FriendsPanel({ onJoin, onGame }: { onJoin?: (code: string) => void; onGame?: OnGame }) {
  const [friends, setFriends] = useState<FriendStatus[] | null>(null);
  const [myRate, setMyRate] = useState<number | null>(null);
  // Oyun isteği: seçilen arkadaş için 4 oyundan biri seçilir
  const [pick, setPick] = useState<FriendStatus | null>(null);
  const [requests, setRequests] = useState<FriendRequest[]>([]);
  const [invites, setInvites] = useState<TableInvite[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => {
    if (!CLOUD) return;
    friendsStatus().then(
      (r) => {
        setFriends(r.friends);
        setMyRate(r.myRate ?? null);
        setRequests(r.requests);
        setInvites(r.invites ?? []);
        setErr(null);
      },
      (e) => setErr(errorText(e)),
    );
  };
  useEffect(() => {
    load();
    if (!CLOUD) return;
    const id = setInterval(load, 30_000);
    return () => clearInterval(id);
  }, []);

  if (!CLOUD)
    return (
      <div className="friends-panel">
        <p className="muted">{t("friendsSoon")}</p>
      </div>
    );

  const respond = async (uid: string, accept: boolean) => {
    setBusy(true);
    try {
      await respondFriendRequest(uid, accept);
      load();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="friends-panel">
      {invites.length > 0 && (
        <div className="friend-requests">
          <div className="stat-label">{t("tableInvites")}</div>
          {invites.map((v) => (
            <div key={v.tableId} className="friend-row invite-row">
              <span className="friend-name">
                {v.name}
                <small className="muted">{v.async ? t("asyncBadge") : t("inviteTable")}</small>
              </span>
              {onJoin && <button type="button" className="primary small-btn" onClick={() => onJoin(v.code)}>{t("joinFree")}</button>}
              <button type="button" className="small-btn" onClick={() => void declineInvite(v.tableId).then(load)}>{t("decline")}</button>
            </div>
          ))}
        </div>
      )}
      {requests.length > 0 && (
        <div className="friend-requests">
          <div className="stat-label">{t("friendRequests")}</div>
          {requests.map((r) => (
            <div key={r.uid} className="friend-row">
              <Avatar name={r.name} seat={1} size="sm" />
              <span className="friend-name">{r.name}</span>
              <button type="button" className="primary small-btn" disabled={busy} onClick={() => void respond(r.uid, true)}>{t("accept")}</button>
              <button type="button" className="small-btn" disabled={busy} onClick={() => void respond(r.uid, false)}>{t("decline")}</button>
            </div>
          ))}
        </div>
      )}
      {err && <p className="error">{err}</p>}
      {friends === null ? (
        <p className="muted">…</p>
      ) : friends.length === 0 ? (
        <p className="muted">{t("friendsEmpty")}</p>
      ) : (
        <div className="friend-list">
          {friends.map((f, i) => (
            <div key={f.uid} className="friend-row">
              <span className="friend-ava">
                <Avatar name={f.name} seat={(i % 5) + 1} size="sm" />
                <i className={`presence ${f.online ? "on" : ""}`} aria-hidden />
              </span>
              <span className="friend-name">
                <span className="friend-name-line">
                  {f.name}
                  {f.rate != null && <span className="friend-tier" style={{ background: rateTier(f.rate).tier.color, color: rateTier(f.rate).tier.table === "usta" ? "#fff" : "#111" }}>{tierName(f.rate)} · %{f.rate}</span>}
                </span>
                <small className="muted">
                  {f.tableStatus === "playing" ? (onGame ? `${t("friendPlaying")} · ${t("friendInGameReq")}` : t("friendPlaying")) : f.tableStatus === "waiting" ? t("friendWaiting") : f.online ? t("online") : t("offline")}
                </small>
              </span>
              {onGame && myRate != null && f.rate != null && (() => {
                const same = sameTier(myRate, f.rate);
                // Oyundaki arkadaşa da gider: "oyunun bitince benimle oynar mısın?" diye sorulur
                const ok = same;
                return (
                  <button type="button" className={`small-btn game-req-btn ${ok ? "primary" : ""}`} disabled={!ok}
                    title={!same ? t("gameRequestOtherTier") : !f.online ? t("offline") : f.tableStatus ? t("friendInGameReq") : undefined}
                    onClick={() => setPick(f)}>🎮 {same ? t("gameRequest") : t("gameRequestOtherTierShort")}</button>
                );
              })()}
              <button type="button" className="link small-btn" aria-label={t("removeFriend")} title={t("removeFriend")}
                onClick={() => { if (confirm(t("removeFriendAsk", { name: f.name }))) void removeFriend(f.uid).then(load); }}>✕</button>
            </div>
          ))}
        </div>
      )}
      {onGame && myRate != null && <p className="muted small game-req-hint">{t("gameRequestHint", { tier: tierName(myRate) })}</p>}
      <p className="muted small">{t("friendsHint")}</p>
      {pick && onGame && (
        <GameRequestModal name={pick.name} online={pick.online} onClose={() => setPick(null)} onPick={(g, w) => onGame(pick, g, w)} />
      )}
    </div>
  );
}
