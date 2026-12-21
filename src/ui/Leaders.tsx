import { useEffect, useState } from "react";
import { LEADER_MIN_GAMES, LEADER_SIZE } from "../economy/config";
import { errorText, formatNumber, t } from "../i18n";
import { CLOUD, currentUser } from "../online/cloud";
import { type Leader, fetchLeaders } from "../online/leaders";
import { myChipsWon, myRate } from "../stats";
import { favoriteGame } from "../feed";
import { Chips } from "./Chips";
import { Avatar } from "./Profile";
import { rateTier } from "../economy/tables";
import { tierName } from "./RateRing";

/** Adın yanında parantez içinde seviyesi (masasının renginde): "(Sosyete oyuncusu)". */
function TierTag({ rate }: { rate: number }) {
  return <span className="leader-tier" style={{ color: rateTier(rate).tier.color }}>({t("leadersTierOf", { tier: tierName(rate) })})</span>;
}

export type LeaderKind = "chips" | "rate";
// 1. kupa (çok özel), 2. altın madalya, 3. gümüş madalya
const MEDALS = ["🏆", "🥇", "🥈"];

/** Ana menünün sol sütunu: en üstte liderlik listeleri, altında Profilim / Ana akış, en altta Kelimelerin Kök Değeri. */
export function LeaderButtons({ onOpen, onInvite, onFeed, onWordNum }: { onOpen: (k: LeaderKind) => void; onInvite?: () => void; onFeed?: (tab: "all" | "mine") => void; onWordNum?: () => void }) {
  return (
    <div className="hub-leaders">
      {/* En üstte (kullanıcının isteği): liderlik listeleri tek satırda iki parça */}
      <div className="hub-feed-row hub-leader-row">
        <button type="button" className="leader-btn leader-chips" onClick={() => onOpen("chips")}><span className="leader-ico">🏆</span><span className="leader-txt">{t("leadersChips")}</span></button>
        <button type="button" className="leader-btn leader-rate" onClick={() => onOpen("rate")}>⭐ {t("leadersRate")}</button>
      </div>
      {/* Liderlik düğmelerinin altında, Kök Değeri'nin üstünde yan yana: Profilim (kendi paylaşımların) ve Ana akış */}
      {onFeed && (
        <div className="hub-feed-row">
          <button type="button" className="leader-btn leader-feed leader-feed-mine" onClick={() => onFeed("mine")}>📰 {t("myProfile")}</button>
          <button type="button" className="leader-btn leader-feed leader-feed-all" onClick={() => onFeed("all")}>🌍 {t("feedTabAll")}</button>
        </div>
      )}
      {/* Kelimelerin Kök Değeri: Profilim / Ana akış'ın altında uzun tek şerit (kullanıcının isteği) */}
      {onWordNum && <button type="button" className="leader-btn leader-wordnum" onClick={onWordNum}>{t("wordNumTitle")}</button>}
      {/* Arkadaşını davet et: liderlik düğmelerinin altında, yeşil */}
      {onInvite && <button type="button" className="leader-btn leader-invite" onClick={onInvite}>🎁 {t("refBtn")}</button>}
    </div>
  );
}

/** Liderlik tablosu: listenin ilk 7 oyuncusu, profilleriyle. */
export function LeadersModal({ kind, name, onClose }: { kind: LeaderKind; name: string; onClose: () => void }) {
  const [list, setList] = useState<Leader[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [myUid, setMyUid] = useState<string | null>(null);
  useEffect(() => {
    if (!CLOUD) return;
    let alive = true;
    currentUser().then((u) => alive && setMyUid(u.uid)).catch(() => {});
    fetchLeaders()
      .then((r) => alive && setList(kind === "chips" ? r.chips : r.rate))
      .catch((e) => alive && setErr(errorText(e)));
    return () => { alive = false; };
  }, [kind]);
  const me = myRate();
  // En çok oynadığı oyun Pişti olan oyuncu başarı oranı listesine giremez
  const pistiOut = kind === "rate" && favoriteGame() === "pisti";
  // Tavla da (kullanıcının kararı, Aralık 2026) yalnızca başarı oranı listesinden çıkar; çip listesinde sınır yok
  // En çok oynadığı oyun Tavla olan oyuncu en çok çip listesine giremez
  const tavlaOut = kind === "rate" && favoriteGame() === "tavla";
  const title = kind === "chips" ? t("leadersChips") : t("leadersRate");
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className={`modal leaders-modal leaders-${kind}`} role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <h3>{kind === "chips" ? "🏆" : "⭐"} {title} <small className="muted">· {t("leadersTop", { n: LEADER_SIZE })}</small></h3>
        {kind === "rate" && <p className="leaders-rule">ℹ️ {t("leadersMinGames", { n: LEADER_MIN_GAMES })} {t("leadersPistiRule")} {t("leadersTavlaRule")}</p>}
        {!CLOUD ? (
          <p className="muted leaders-empty">{t("leadersOffline")}</p>
        ) : err ? (
          <p className="login-err">{err}</p>
        ) : !list ? (
          <p className="muted">{t("leadersLoading")}</p>
        ) : !list.length ? (
          <p className="muted leaders-empty">{t("leadersEmpty")}</p>
        ) : (
          <ol className="leaders-list">
            {list.map((p, i) => (
              <li key={p.uid} className={`leader-row${p.uid === myUid ? " me" : ""}`}>
                <span className="leader-rank">{MEDALS[i] ?? i + 1}</span>
                <Avatar name={p.name} seat={0} size="sm" photo={null} rate={p.rate} tierColor />
                <span className="leader-name">{p.name} <TierTag rate={p.rate} />{p.uid === myUid && <small> · {t("leadersYou")}</small>}</span>
                <span className="leader-value">
                  {kind === "chips" ? <Chips amount={p.chipsWon} /> : <><b>%{p.rate}</b><small className="muted"> · {t("leadersGames", { n: formatNumber(p.played) })}</small></>}
                </span>
              </li>
            ))}
          </ol>
        )}
        {/* Oyuncunun kendi durumu (listede değilse) */}
        {!(list && myUid && list.some((p) => p.uid === myUid)) && <div className="leader-row leader-self">
          <span className="leader-rank">👤</span>
          <Avatar name={name} seat={0} size="sm" rate={me.rate} tierColor />
          <span className="leader-name">{name} <TierTag rate={me.rate} /> <small>· {t("leadersYou")}</small></span>
          <span className="leader-value">
            {kind === "chips" ? <Chips amount={myChipsWon()} />
              : pistiOut ? <small className="leader-progress leader-pisti-out">🂡 {t("leadersPistiOut")}</small>
              : tavlaOut ? <small className="leader-progress leader-tavla-out">🎲 {t("leadersTavlaOut")}</small>
              : me.played >= LEADER_MIN_GAMES ? <><b>%{me.rate}</b><small className="muted"> · {t("leadersGames", { n: formatNumber(me.played) })}</small></>
              : <small className="leader-progress">{t("leadersProgress", { played: formatNumber(me.played), n: LEADER_MIN_GAMES })}</small>}
          </span>
        </div>}
        <div className="modal-actions"><button type="button" className="primary" onClick={onClose}>{t("close")}</button></div>
      </div>
    </div>
  );
}
