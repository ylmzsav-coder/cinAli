import { RULES } from "../game/engine";
import { TABLES, turnSecondsFor, winnerPrize } from "../economy/tables";
import { gameLang } from "../game/lang";
import { t } from "../i18n";
import { TABLE_TURN_SECONDS } from "../economy/config";
import { COPYRIGHT_YEAR } from "./Menu";
import { Chips } from "./Chips";
import { RuleList, allRules } from "./LobbyRules";

export function Rules({ onBack, onLicenses }: { onBack: () => void; onLicenses?: () => void }) {
  const lang = gameLang();
  const rules = allRules();
  return (
    <div className="page">
      <button type="button" className="link" onClick={onBack}>{t("back")}</button>
      <h1>{t("rulesTitle")}</h1>
      <RuleList items={rules} />
      <h2>{t("feeTitle")}</h2>
      <div className="fee-wrap">
        <table className="fee-table">
          <thead>
            <tr><th>{t("feeTable")}</th><th>{t("feePlayers")}</th><th>{t("feeEntry")}</th><th>{t("feeWinner")}</th><th>{t("feeTurn")}</th><th>{t("feeMinWord")}</th></tr>
          </thead>
          <tbody>
            {TABLES.map((tb) => {
              const group = tb.id.startsWith("caylak") ? t("table_caylak") : tb.id.startsWith("carli") ? t("playCarli") : tb.id.startsWith("usta") ? t("table_usta") : t("ozelShort");
              return (
                <tr key={tb.id}>
                  <td>{group}</td>
                  <td>{tb.players ?? 4}</td>
                  <td><Chips amount={tb.entry} /></td>
                  <td><Chips amount={winnerPrize(tb)} /></td>
                  <td>{turnSecondsFor(tb) >= 60 && turnSecondsFor(tb) % 60 === 0 && turnSecondsFor(tb) > 60 ? t("feeMin", { n: turnSecondsFor(tb) / 60 }) : t("feeSec", { n: turnSecondsFor(tb) })}</td>
                  <td>{t("feeLetters", { n: tb.minWord ?? 2 })}</td>
                </tr>
              );
            })}
            <tr><td>{t("practiceShort")}</td><td>2</td><td colSpan={2}>{t("feeFree")}</td><td>{t("feeSec", { n: TABLE_TURN_SECONDS })}</td><td>{t("feeLetters", { n: 2 })}</td></tr>
          </tbody>
        </table>
      </div>
      <h2>{t("howTitle")}</h2>
      <ul className="rules">
        <li>{t("how_1")}</li>
        <li>{t("how_2", { need: RULES.openThreshold })}</li>
        <li>{t("how_3")}</li>
        <li>{t("how_4")}</li>
      </ul>
      <h2>{t("distTitle", { lang: lang.name })}</h2>
      <div className="dist">
        {lang.alphabet.map((l) => (
          <span key={l}>{l}×{lang.counts[l]}</span>
        ))}
      </div>
      <p className="muted small">{t("dictSource")}</p>
      <p className="muted small">{t("copyright", { year: COPYRIGHT_YEAR })}</p>
      {onLicenses && <button type="button" className="link small" onClick={onLicenses}>📜 {t("licensesLink")}</button>}
    </div>
  );
}
