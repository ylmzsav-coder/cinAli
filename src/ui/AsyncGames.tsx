import { useEffect, useState } from "react";
import { errorText, t } from "../i18n";
import { call } from "../online/cloud";
import { type AsyncDone, type AsyncGame, asyncGames } from "../online/social";
import { type GameRequestGame, gameOf, tableById } from "../economy/tables";
import { gameLabel } from "./Friends";
import { shortLeft } from "./timeLeft";

/**
 * Profilim → Aktif oyunlarım: arkadaşla bekleyen oyunlar (hamle 36 saat).
 * "Sıra sende" olanlar üstte; dokununca masaya dönülür. Kabul edilmemiş davetten vazgeçilebilir.
 */
export function AsyncGamesModal({ onClose, onOpen, onRematch, start = "active" }: { start?: "active" | "done"; onClose: () => void; onOpen: (tableId: string) => void; onRematch?: (uid: string, name: string, game: GameRequestGame) => void }) {
  const [tab, setTab] = useState<"active" | "done">(start);
  const [list, setList] = useState<AsyncGame[] | null>(null);
  const [done, setDone] = useState<AsyncDone[]>([]);
  const [max, setMax] = useState(10);
  const [err, setErr] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const load = () => void asyncGames().then((r) => { setList(r.list); setDone(r.done ?? []); setMax(r.max); }, (e) => setErr(errorText(e)));
  useEffect(() => {
    load();
    const iv = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(iv);
  }, []);
  const cancel = (g: AsyncGame) => {
    if (!confirm(t("asyncCancelAsk", { name: g.opponent ?? "?" }))) return;
    void call("leaveTable", { tableId: g.id }).then(load, (e) => setErr(errorText(e)));
  };
  return (
    <div className="modal-bg async-games-bg" onClick={(e) => { e.stopPropagation(); onClose(); }}>
      <div className="modal async-games-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t("asyncGamesTitle")}>
        <button type="button" className="profile-close" onClick={onClose} aria-label={t("close")}>✕</button>
        <h3>{t("asyncGamesTitle")}</h3>
        <div className="async-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === "active"} className={`async-tab-active ${tab === "active" ? "primary" : ""}`} onClick={() => setTab("active")}>
            {t("asyncTabActive")}{list?.length ? ` · ${list.length}` : ""}
          </button>
          <button type="button" role="tab" aria-selected={tab === "done"} className={`async-tab-done ${tab === "done" ? "primary" : ""}`} onClick={() => setTab("done")}>
            {t("asyncTabDone")}{done.length ? ` · ${done.length}` : ""}
          </button>
        </div>
        {err && <p className="toast error-toast">{err}</p>}
        {tab === "done" ? (
          list === null ? <p className="muted">{t("connecting")}</p>
          : done.length === 0 ? <p className="muted async-empty">{t("asyncDoneEmpty")}</p>
          : (
            <div className="async-list">
              {done.map((g) => {
                const game = gameOf(tableById(g.type));
                return (
                  <div key={g.id} className={`async-row done ${g.result}`}>
                    <div className="async-open">
                      <span className="async-game">{gameLabel(game)}</span>
                      <span className="async-opp">{g.opponent ?? "—"} · {new Date(g.at).toLocaleDateString()}</span>
                      <span className="async-state">
                        <b className={`async-result ${g.result}`}>{t(g.result === "won" ? "asyncWon" : g.result === "lost" ? "asyncLost" : "asyncDraw")}</b>
                        {g.reason && <small>{t(`asyncReason_${g.reason}` as "asyncReason_timeout")}</small>}
                      </span>
                    </div>
                    {onRematch && g.oppUid && game !== "w101" && ( /* Word 101 kaldırıldı: rövanş yok */
                      <button type="button" className="small-btn primary async-rematch" onClick={() => { onClose(); onRematch(g.oppUid!, g.opponent ?? "?", game); }}>{t("asyncRematch")}</button>
                    )}
                  </div>
                );
              })}
            </div>
          )
        ) : list === null ? (
          <p className="muted">{t("connecting")}</p>
        ) : list.length === 0 ? (
          <p className="muted async-empty">{t("asyncGamesEmpty")}</p>
        ) : (
          <div className="async-list">
            {list.map((g) => {
              const waiting = g.status === "waiting";
              const left = g.deadline ? Math.max(0, Math.ceil((g.deadline - now) / 1000)) : null;
              return (
                <div key={g.id} className={`async-row ${g.myTurn ? "my-turn" : ""} ${waiting ? "waiting" : ""}`}>
                  <button type="button" className="async-open" disabled={waiting} onClick={() => { onClose(); onOpen(g.id); }}>
                    <span className="async-game">{gameLabel(gameOf(tableById(g.type)))}</span>
                    <span className="async-opp">{g.oppBot ? t("asyncVsBot") : g.opponent ?? "—"}</span>
                    <span className="async-state">
                      <b>{waiting ? t("asyncInviteWait") : g.myTurn ? t("asyncMyTurn") : t("asyncTheirTurn")}</b>
                      {left !== null && <small>{t("asyncLeft", { t: shortLeft(left) })}</small>}
                    </span>
                  </button>
                  {waiting && g.host && <button type="button" className="small-btn" onClick={() => cancel(g)}>{t("asyncCancel")}</button>}
                </div>
              );
            })}
          </div>
        )}
        <p className="muted small">{t("asyncGamesInfo", { n: max })}</p>
      </div>
    </div>
  );
}
