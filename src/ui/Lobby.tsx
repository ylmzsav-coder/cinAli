import { isOwner } from "../economy/wallet";
import { MicIcon } from "./MicIcon";
import { useEffect, useState } from "react";
import type { TableConfig } from "../economy/tables";
import { friendsAllowed, rateAllows, tableById, winnerPrize } from "../economy/tables";
import { myRate } from "../stats";
import { rateBlockMessage } from "./rateBlock";
import { type TwoMode } from "./TwoPlayer";
import { formatNumber, t } from "../i18n";
import { Avatar } from "./Profile";
import { Chips } from "./Chips";
import { LobbyRulesLink } from "./LobbyRules";
import { DiceIcon } from "./Dice";
import { TeapotIcon } from "./Teapot";
import { TopHatIcon } from "./TopHat";

/** Bekleme süresi (19 × 2 = 38 sn): bu sürede çevrimiçi oyuncu gelmezse boş koltuklara bilgisayar oyuncuları oturur. */
export const WAIT_SECONDS = 38;

/** Oyun bağlantısını (davet) paylaşır; paylaşım yoksa panoya kopyalar. Sonuç mesajını döndürür. */
export async function shareInvite(code?: string): Promise<string | null> {
  const base = `${location.origin}${location.pathname}`;
  const link = code ? `${base}#join=${code}` : base;
  const text = code ? t("inviteText", { code }) : t("inviteAppText");
  try {
    if (navigator.share) {
      await navigator.share({ title: "Word Uzay Okey", text, url: link });
      return null;
    }
    await navigator.clipboard.writeText(`${text}\n${link}`);
    return t("copied");
  } catch {
    return null; // paylaşım iptal edildi
  }
}

/** Boş koltuk: "+ DAVET ET". */
/** Boş koltuk (arkadaş daveti olmayan masalarda): oyuncu bekleniyor. */
export function EmptySeat({ className = "" }: { className?: string }) {
  return (
    <div className={`invite-seat empty-seat lobby-seat ${className}`} aria-label={t("seatWaiting")}>
      <span className="invite-plus wait-dots" aria-hidden><i /><i /><i /></span>
      <span className="invite-label">{t("seatWaiting")}</span>
    </div>
  );
}

/** Dolu koltuk (çevrimiçi bekleme masası): oturan oyuncunun adı. */
export function TakenSeat({ name, seat, className = "" }: { name: string; seat: number; className?: string }) {
  return (
    <div className={`invite-seat taken-seat lobby-seat ${className}`}>
      <Avatar name={name} seat={seat} size="sm" />
      <span className="invite-label">{name}</span>
    </div>
  );
}

export function InviteSeat({ onInvite, className = "" }: { onInvite: () => void; className?: string }) {
  return (
    <button type="button" className={`invite-seat lobby-seat ${className}`} onClick={onInvite}>
      <span className="invite-plus" aria-hidden>+</span>
      <span className="invite-label">{t("inviteSeat")}</span>
    </button>
  );
}

/**
 * Masaya oturunca bekleme ekranı (cihazda oynanan çipli masa). Boş koltuklara
 * arkadaş davet edilebilir; süre dolunca ya da "Şimdi başlat" ile boş koltuklara
 * bilgisayar oyuncuları oturur ve oyun başlar. Giriş ücreti oyun başlarken alınır.
 */
export function TableLobby({ table, name, onStart, onLeave, entry, prize, players, friends: friendsProp, className = "", remaining, others }: { table?: TableConfig; className?: string; name: string; onStart: () => void; onLeave: () => void;
  /** Masa tanımı olmayan odalar (Word 101, Uzay, Çiftetelli) için giriş, ödül, kişi sayısı ve davet */
  entry?: number; prize?: number; players?: number; friends?: boolean;
  /** Çevrimiçi masa: kalan süreyi sunucu verir (sayaç burada işlemez, süre dolunca masayı sunucu başlatır) */
  remaining?: number;
  /** Çevrimiçi masa: üst, sol, sağ koltuklarda oturanların adları (boşsa null) */
  others?: (string | null)[] }) {
  const [own, setLeft] = useState(WAIT_SECONDS);
  const left = remaining ?? own;
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (remaining !== undefined) return;
    if (own <= 0) {
      onStart();
      return;
    }
    const id = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [own, remaining]); // eslint-disable-line react-hooks/exhaustive-deps

  const invite = async () => setMsg(await shareInvite());
  // Arkadaş daveti yalnızca Fifty Cent ve Sosyete Özel'de (Çayhane ve Çarli'de yok)
  const friends = friendsProp ?? (table ? friendsAllowed(table) : true);
  const seats = players ?? table?.players ?? 4;

  return (
    <div className={`lobby ${className}`}>
      <div className="lobby-felt">
        <button type="button" className="leave-round" onClick={onLeave}>{t("leaveTableShort")}</button>
        {(seats > 2 ? ["seat-top", "seat-left", "seat-right"] : ["seat-top"]).map((pos, i) => {
          const who = others?.[i];
          if (who) return <TakenSeat key={pos} className={pos} name={who} seat={i + 1} />;
          return friends ? <InviteSeat key={pos} className={pos} onInvite={() => void invite()} /> : <EmptySeat key={pos} className={pos} />;
        })}
        <div className="lobby-me lobby-seat">
          <Avatar name={name} seat={0} size="md" rate={myRate().rate} />
          <span>{name}</span>
        </div>

        <div className="lobby-panel">
          <div className="lobby-info">
            <div className="lobby-row"><span className="muted small">{t("entry")}</span><Chips amount={entry ?? table?.entry ?? 0} /></div>
            <div className="lobby-row"><span className="muted small">{t("toWinner")}</span><Chips amount={prize ?? (table ? winnerPrize(table) : 0)} /></div>
            {/* Bekleme: noktalar sırayla zıplar, kum saati döner (kullanıcının isteği) */}
            <div className="lobby-wait">{t("lobbyWaiting").replace(/[….]+$/, "")}<span className="wait-dots inline" aria-hidden><i /><i /><i /></span></div>
            <div className="muted small lobby-count"><span className="hourglass" aria-hidden>⏳</span>{t(seats > 2 ? "lobbyBots" : "lobbyBots1", { n: formatNumber(Math.max(0, left)) })}</div>
            <button type="button" className="primary" onClick={onStart}>{t("startNow")}</button>
            <LobbyRulesLink />
            {msg && <div className="toast">{msg}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Bütün oda girişlerinde aynı iki düğme: Otur ve Arkadaşla oyna (Sosyete düzeni). */
export function SitFriendChoices({ onSit, onFriend, note, friendSoon }: { onSit: () => void; onFriend: () => void; note: string; friendSoon?: boolean }) {
  return (
    <div className="sosyete-choices">
      <button type="button" className="primary big sosyete-sit" onClick={onSit}><span className="sit-chair" aria-hidden>🪑</span> {t("sit")}</button>
      <button type="button" className="big sosyete-friend" aria-disabled={friendSoon || undefined} onClick={onFriend}>
        <span>👥 {t("tpFriend")}</span>
        <small className="sosyete-friend-note">{note}</small>
      </button>
    </div>
  );
}

/** Sosyete: dört kişilik yüksek girişli masalar (100 → 400, 1.000 → 4.000, 10.000 → 40.000). */
export function SosyeteLobby({ name, onClose, onPick, room = "sosyete" }: { name: string; onClose: () => void; onPick: (tb: TableConfig, mode?: "random" | "friend") => void; room?: "sosyete" | "carli" | "cayhane" }) {
  // Aynı lobi Sosyete (3 masa, sohbetli), Çarli (3 masa) ve Çayhane (3 masa) için kullanılır
  const cayhane = room === "cayhane";
  const carli = room === "carli" || cayhane; // Çarli ve Çayhane: 2 masa; Çarli'de yazılı ve sesli sohbet var, Çayhane'de yok
  const ids = cayhane ? (["caylak25", "caylak50"] as const) : room === "carli" ? (["carli", "carli2"] as const) : (["usta", "usta2", "usta5"] as const);
  const [id, setId] = useState<string>(ids[0]);
  const tb = tableById(id)!;
  // Giriş şartı: başarı oranı en az %76 (altındaki oyuncu bu masada oynayamaz)
  const me = myRate();
  // Sahip modu (yalnızca bu cihaz): başarı oranı ve seviye şartı uygulanmaz
  const allowed = isOwner() || rateAllows(tb, me.rate, me.played);
  return (
    <div className={`lobby ozel-lobby sosyete-lobby ${cayhane ? "cayhane-lobby" : carli ? "carli-lobby" : ""}`}>
      <div className="lobby-felt">
        <button type="button" className="leave-round" onClick={onClose}>{t("leaveTableShort")}</button>
        <div className="seat-top room-seat">
          {cayhane ? <><span className="room-radar small" aria-hidden><span><TeapotIcon size="1.2em" /></span></span> {t("playCaylak")}</> : carli ? <><span className="room-radar small" aria-hidden><span><DiceIcon size="1.2em" /></span></span> {t("carliTitle")}</> : <><span className="room-radar small" aria-hidden><span><TopHatIcon size="1.2em" /></span></span> {t("playUsta")}</>}{room !== "carli" && <> · {t("ctFourPlayers")}</>}
        </div>
        <div className="lobby-me">
          <Avatar name={name} seat={0} size="md" rate={myRate().rate} />
          <span>{name}</span>
        </div>
        <div className="lobby-panel">
          <div className="lobby-info">
            {!cayhane && <div className="room-tag">💬 <MicIcon size="1em" /> {t("sosyeteChat")}</div>}
            <div className="room-stake ozel-stake" role="radiogroup" aria-label={t("stakeLabel")}>
              {ids.map((k) => {
                const x = tableById(k)!;
                return (
                  <button key={k} type="button" role="radio" aria-checked={id === k} className={id === k ? "on" : ""} onClick={() => setId(k)}>
                    <span><Chips amount={x.entry} /></span>
                    <span className="room-stake-arrow">→ <Chips amount={winnerPrize(x)} /></span>
                  </button>
                );
              })}
            </div>
            {allowed ? (
              // Rastgele oyuncularla otur ya da arkadaşla iki kişilik özel odada (davet kodu) oyna
              <SitFriendChoices onSit={() => onPick(tb, "random")} onFriend={() => onPick(tb, "friend")}
                note={cayhane ? t("friendRoomNote") : t("sosyeteFriendNote")} />
            ) : (
              <div className="rate-block" role="alert">
                <b>⛔ {rateBlockMessage(tb, me).title}</b>
                <span>{rateBlockMessage(tb, me).text}</span>
              </div>
            )}
            <LobbyRulesLink />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Fifty Cent giriş ekranı (4 kişilik): Sosyete ile aynı görünüm.
 * Ortada giriş seçimi ve Otur (dört kişilik masa; boş koltuklara bilgisayar oturur) / Arkadaşla oyna (2 kişilik özel oda) düğmeleri.
 */
export function TwoLobby({ name, onClose, onPick }: {
  name: string;
  onClose: () => void;
  onPick: (tb: TableConfig, mode: TwoMode) => void;
}) {
  const ids = ["ozel2", "ozel2u", "ozel2b"] as const;
  const [id, setId] = useState<string>(ids[0]);
  const tb = tableById(id)!;
  // Fifty Cent giriş şartı: başarı oranı en az %50
  const me = myRate();
  // Sahip modu (yalnızca bu cihaz): başarı oranı ve seviye şartı uygulanmaz
  const allowed = isOwner() || rateAllows(tb, me.rate, me.played);
  return (
    <div className="lobby ozel-lobby">
      <div className="lobby-felt">
        <button type="button" className="leave-round" onClick={onClose}>{t("leaveTableShort")}</button>
        <div className="seat-top room-seat"><span className="room-radar small" aria-hidden><span>🚘</span></span> {t("ozelTitle")}</div>
        <div className="lobby-me">
          <Avatar name={name} seat={0} size="md" rate={myRate().rate} />
          <span>{name}</span>
        </div>
        <div className="lobby-panel">
          <div className="lobby-info">
            <div className="room-tag">💬 <MicIcon size="1em" /> {t("sosyeteChat")}</div>
            <div className="room-stake ozel-stake" role="radiogroup" aria-label={t("stakeLabel")}>
                {ids.map((k) => {
                  const x = tableById(k)!;
                  return (
                    <button key={k} type="button" role="radio" aria-checked={id === k} className={id === k ? "on" : ""} onClick={() => setId(k)}>
                      <span><Chips amount={x.entry} /></span>
                      <span className="room-stake-arrow">→ <Chips amount={winnerPrize(x)} /></span>
                    </button>
                  );
                })}
              </div>
            {allowed ? (
              <SitFriendChoices onSit={() => onPick(tb, "random")} onFriend={() => onPick(tb, "friend")} note={t("sosyeteFriendNote")} />
            ) : (
              <div className="rate-block" role="alert">
                <b>⛔ {rateBlockMessage(tb, me).title}</b>
                <span>{rateBlockMessage(tb, me).text}</span>
              </div>
            )}
            <LobbyRulesLink />
          </div>
        </div>
      </div>
    </div>
  );
}
