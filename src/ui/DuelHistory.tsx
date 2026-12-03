/**
 * Kelime Düellosu: "Biten oyunlarım" listesi.
 * - Her satırda rakip, iki oyuncunun puanı, sonuç ve ne zaman bittiği yazar.
 * - Satıra dokununca: aynı rakibe tekrar oyun isteği gönder ya da bu oyunu sil.
 * - Kutucukları işaretleyip seçilenleri silme, tümünü seçme ya da tümünü silme.
 */
import { useState } from "react";
import { t, uiLocale } from "../i18n";
import { DuelRecord, deleteDuelHistory, loadDuelHistory } from "../stats";

/** "10 gün önce", "3 saat önce" gibi göreli zaman. */
function ago(ts: number): string {
  const sec = Math.round((ts - Date.now()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(uiLocale(), { numeric: "auto" });
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [["year", 31536000], ["month", 2592000], ["day", 86400], ["hour", 3600], ["minute", 60]];
  for (const [unit, s] of steps) if (Math.abs(sec) >= s) return rtf.format(Math.trunc(sec / s), unit);
  return rtf.format(0, "minute");
}

interface Props {
  onClose: () => void;
  onRematch: (r: DuelRecord) => void;
  /** Süren oyun var: yeni oyun isteği gönderilemez. */
  busy: boolean;
}

export function DuelHistory({ onClose, onRematch, busy }: Props) {
  const [list, setList] = useState<DuelRecord[]>(() => loadDuelHistory());
  const [checked, setChecked] = useState<string[]>([]);
  const [open, setOpen] = useState<DuelRecord | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const remove = (ids?: string[]) => {
    deleteDuelHistory(ids);
    setList(loadDuelHistory());
    setChecked((c) => (ids ? c.filter((x) => !ids.includes(x)) : []));
  };
  const toggle = (id: string) => setChecked((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  const allChecked = list.length > 0 && checked.length === list.length;

  return (
    <div className="modal-bg dh-bg" onClick={onClose}>
      <div className="modal duel-history" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t("duelHistory")}>
        <header className="dh-head">
          <h3>📜 {t("duelHistory")}</h3>
          <button type="button" className="dh-close" onClick={onClose} aria-label={t("close")}>✕</button>
        </header>
        {list.length > 0 && (
          <div className="dh-tools">
            <label className="dh-all">
              <input type="checkbox" checked={allChecked} onChange={() => setChecked(allChecked ? [] : list.map((r) => r.id))} />
              {t("duelHistorySelectAll")}
            </label>
            <button type="button" className="danger dh-del" disabled={!checked.length}
              onClick={() => confirm(t("duelHistoryDeleteAsk", { n: checked.length })) && remove(checked)}>
              🗑 {t("duelHistoryDeleteSel", { n: checked.length })}
            </button>
          </div>
        )}
        <ul className="dh-list">
          {list.length === 0 && <li className="dh-empty muted">{t("duelHistoryEmpty")}</li>}
          {list.map((r) => (
            <li key={r.id} className={`dh-row dh-${r.result}`}>
              <button type="button" className="dh-main" onClick={() => setOpen(r)}>
                <span className="dh-avatar" aria-hidden>{r.opp.slice(0, 1).toUpperCase()}</span>
                <span className="dh-info">
                  <b className="dh-name">{r.opp}</b>
                  <span className="dh-score">{t("duelHistoryScore", { me: r.me, them: r.them })}</span>
                  <span className="dh-when">🕓 {t("duelHistoryEnded", { when: ago(r.endedAt) })}</span>
                </span>
                <span className="dh-result">{r.result === "won" ? "🏆" : r.result === "drawn" ? "🤝" : r.timedOut ? "⏰" : r.resigned ? "🏳️" : "✖"}</span>
              </button>
              <input type="checkbox" className="dh-check" checked={checked.includes(r.id)} onChange={() => toggle(r.id)} aria-label={r.opp} />
              <button type="button" className="dh-x" onClick={() => remove([r.id])} aria-label={t("duelHistoryDeleteOne")}>✕</button>
            </li>
          ))}
        </ul>
        {list.length > 0 && (
          <div className="modal-actions">
            <button type="button" className="danger" onClick={() => confirm(t("duelHistoryDeleteAllAsk")) && remove()}>🗑 {t("duelHistoryDeleteAll")}</button>
          </div>
        )}
      </div>

      {open && (
        <div className="modal-bg" onClick={(e) => { e.stopPropagation(); setOpen(null); setNote(null); }}>
          <div className="modal dh-detail" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={open.opp}>
            <h3>{open.result === "won" ? "🏆 " : open.result === "drawn" ? "🤝 " : ""}{open.opp}</h3>
            <p className="dh-detail-score">{t("duelHistoryScore", { me: open.me, them: open.them })}</p>
            <p className="muted">{t("duelHistoryEnded", { when: ago(open.endedAt) })}</p>
            {note && <p className="error">{note}</p>}
            <div className="modal-actions dh-detail-actions">
              <button type="button" className="primary" onClick={() => (busy ? setNote(t("duelHistoryBusy")) : onRematch(open))}>
                🔁 {t("duelRematchSend", { name: open.opp })}
              </button>
              <button type="button" className="danger" onClick={() => { remove([open.id]); setOpen(null); }}>🗑 {t("duelHistoryDeleteOne")}</button>
              <button type="button" onClick={() => { setOpen(null); setNote(null); }}>{t("close")}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
