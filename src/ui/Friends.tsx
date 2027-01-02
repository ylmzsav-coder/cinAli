import { useEffect, useState } from "react";
import { errorText, t } from "../i18n";
import { CLOUD } from "../online/cloud";
import { type FriendRequest, type FriendStatus, type TableInvite, declineInvite, friendsStatus, removeFriend, respondFriendRequest } from "../online/social";
import { Avatar } from "./Profile";
import { GAME_REQUEST_GAMES, LOCAL_REQUEST_GAMES, ONLINE_GAMES, type GameRequestGame, rateTier, sameTier } from "../economy/tables";
import { tierName } from "./RateRing";
import { GameIcon } from "./GameIcon";

/** Oyun isteği penceresindeki oyun adları (simge + ad). */
export const gameLabel = (g: GameRequestGame | "w101") => // "w101": süren eski Word 101 oyunları için
  g === "okey" ? <><GameIcon game="wordokey" /> Word Okey</>
  : g === "w101" ? <>🎯 Word 101</>
  : g === "uzay" ? <><GameIcon game="uzay" /> {t("spaceTitle")}</>
  : g === "pisti" ? <><GameIcon game="pisti" /> {t("pistiTitle")}</>
  : g === "tavla" ? <><GameIcon game="tavla" /> {t("tavlaTitle")}</>
  : g === "batak" ? <><GameIcon game="batak" /> {t("batakTitle")}</>
  : g === "numokey" ? <><GameIcon game="okey" /> {t("okTitle")}</>
  : g === "okey101" ? <><GameIcon game="okey101" /> {t("ok101Title")}</>
  : <><GameIcon game="cifte" /> {t("ciftetelliButton")}</>;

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
