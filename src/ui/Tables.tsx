import { useState } from "react";
import { TABLES, TableConfig, winnerPrize } from "../economy/tables";
import { CLOUD } from "../online/cloud";
import { TABLE_ENTRY, TABLE_PRIZE } from "../economy/config";
import { useWallet } from "../economy/useWallet";
import { t } from "../i18n";
import { KumbaraIcon } from "./Kumbara";
import { Chips } from "./Chips";
import { TwoPlayerChoices, type TwoMode } from "./TwoPlayer";

interface Props {
  onPick: (t: TableConfig) => void;
  /** İki kişilik oda: rastgele oyuncu, arkadaşla ya da bilgisayara karşı. */
  onTwo: (t: TableConfig, mode: TwoMode) => void;
  onCreatePrivate: (t: TableConfig) => void;
  onJoinCode: (code: string) => void;
  onShop: () => void;
  onBack: () => void;
}

export function Tables({ onPick, onTwo, onCreatePrivate, onJoinCode, onShop, onBack }: Props) {
  const w = useWallet();
  const [level, setLevel] = useState(TABLES[0].id);
  const [code, setCode] = useState("");
  const chosen = TABLES.find((x) => x.id === level)!;
  return (
    <div className="page">
      <div className="page-head">
        <button type="button" className="link" onClick={onBack}>{t("back")}</button>
        <button type="button" className="balance small-balance" onClick={onShop} aria-label={t("balanceAria")}>
          <Chips amount={w.balance} loading={!w.ready} icon={<KumbaraIcon />} /> <span className="plus-chip">+</span>
        </button>
      </div>
      <h1>{t("chipTables")}</h1>
      <p className="muted small">{t("tablesDesc", { entry: TABLE_ENTRY, prize: TABLE_PRIZE })}</p>
      <div className="tables">
        {TABLES.map((tb) => {
          const afford = w.balance >= tb.entry;
          return (
            <div key={tb.id} className={`table-card tc-${tb.id}`}>
              <div className="tc-name">{t(`table_${tb.id}` as "table_caylak")}</div>
              <div className="muted small">{t(`opponents_${tb.level}`)}</div>
              <div className="tc-row"><span className="muted small">{t("entry")}</span><Chips amount={tb.entry} /></div>
              <div className="tc-row"><span className="muted small">{t("toWinner")}</span><Chips amount={winnerPrize(tb)} /></div>
              {!w.ready ? (
                <button type="button" disabled aria-busy>…</button>
              ) : afford && (tb.players ?? 4) === 2 ? (
                <TwoPlayerChoices onRandom={() => onTwo(tb, "random")} onFriend={() => onTwo(tb, "friend")} onBot={() => onTwo(tb, "bot")} />
              ) : afford ? (
                <button type="button" className="primary" onClick={() => onPick(tb)}>{t("sit")}</button>
              ) : (
                <button type="button" onClick={onShop}>{t("chipsMissing", { n: tb.entry - w.balance })}</button>
              )}
            </div>
          );
        })}
      </div>

      <h2>{t("playFriends")}</h2>
      {CLOUD ? (
        <div className="friends">
          <p className="muted small">{t("friendsDesc")}</p>
          <div className="friends-row">
            <select value={level} onChange={(e) => setLevel(e.target.value)} aria-label={t("entry")}>
              {TABLES.map((tb) => (
                <option key={tb.id} value={tb.id}>
                  {t(`table_${tb.id}` as "table_caylak")} · {tb.entry.toLocaleString()}
                </option>
              ))}
            </select>
            <button type="button" className="primary" disabled={!w.ready || w.balance < chosen.entry}
              onClick={() => onCreatePrivate(chosen)}>{t("createPrivate")}</button>
          </div>
          <form className="friends-row" onSubmit={(e) => {
            e.preventDefault();
            if (code.trim().length >= 6) onJoinCode(code.trim().toUpperCase());
          }}>
            <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 6))}
              placeholder={t("tableCode")} aria-label={t("tableCode")} autoCapitalize="characters" className="code-input" />
            <button type="submit" disabled={code.trim().length < 6}>{t("joinWithCode")}</button>
          </form>
        </div>
      ) : (
        <p className="muted small">{t("needsOnline")}</p>
      )}
    </div>
  );
}
