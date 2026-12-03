/**
 * Kelime Düellosu: "Aktif oyunlarım" listesi. Aynı anda birden fazla düello oynanabilir;
 * yarım kalan her düello burada durur, dokununca kaldığı yerden açılır.
 */
import { DUEL_MOVE_HOURS } from "../economy/config";
import { duelMyTurn, duelOppReadyAt } from "../duelNotify";
import { t } from "../i18n";
import type { SavedGame } from "../storage";

interface Props {
  list: SavedGame[];
  onClose: () => void;
  onOpen: (seed: number) => void;
  /** Yeni düello için düello odasına git. */
  onNew?: () => void;
}

const left = (ms: number) => `${Math.floor(ms / 3600_000)}${t("hourShort")} ${Math.floor((ms % 3600_000) / 60_000)}${t("minuteShort")}`;

export function ActiveDuels({ list, onClose, onOpen, onNew }: Props) {
  return (
    <div className="modal-bg dh-bg" onClick={onClose}>
      <div className="modal duel-history active-duels" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t("duelActive")}>
        <header className="dh-head">
          <h3>▶ {t("duelActive")}</h3>
          <button type="button" className="dh-close" onClick={onClose} aria-label={t("close")}>✕</button>
        </header>
        <ul className="dh-list">
          {list.length === 0 && <li className="dh-empty muted">{t("duelActiveEmpty")}</li>}
          {list.map((g) => {
            const st = g.state;
            const opp = st.players[1]?.name ?? "?";
            // Rakip düşünme süresini doldurduysa sıra oyuncuya geçmiş sayılır
            const mine = duelMyTurn(st);
            const start = duelOppReadyAt(st) ?? st.turnAt;
            const ms = start ? Math.max(0, start + DUEL_MOVE_HOURS * 3600_000 - Date.now()) : null;
            return (
              <li key={st.seed} className={`dh-row ad-row${mine ? " ad-mine" : ""}`}>
                <button type="button" className="dh-main" onClick={() => onOpen(st.seed)}>
                  <span className="dh-avatar" aria-hidden>{opp.slice(0, 1).toUpperCase()}</span>
                  <span className="dh-info">
                    <b className="dh-name">{opp}</b>
                    <span className="dh-score">{t("duelHistoryScore", { me: st.players[0].points ?? 0, them: st.players[1]?.points ?? 0 })}</span>
                    <span className="dh-when">{mine ? `🟢 ${t("duelYourTurn")}` : `⏳ ${t("duelTheirTurn")}`}{mine && ms !== null ? ` · ${ms > 0 ? left(ms) : "⏰"}` : ""}</span>
                  </span>
                  <span className="dh-result ad-play">▶</span>
                </button>
              </li>
            );
          })}
        </ul>
        {onNew && (
          <div className="modal-actions">
            <button type="button" className="primary" onClick={onNew}>⚔️ {t("duelNewGame")}</button>
          </div>
        )}
      </div>
    </div>
  );
}
