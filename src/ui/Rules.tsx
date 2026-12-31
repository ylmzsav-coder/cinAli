import { BATAK_STAKES, MATCH_TURN_SECONDS, NUM_OKEY_STAKES, TAVLA_STAKES, TAVLA_TURN_SECONDS, matchStakes } from "../economy/config";
import { MATCH_SEATS, RETIRED_TABLES, SOSYETE_OPEN_NEED, TABLES, turnSecondsFor, winnerPrize } from "../economy/tables";
import { gameLang } from "../game/lang";
import { t } from "../i18n";
import { COPYRIGHT_YEAR } from "./Menu";
import { Chips } from "./Chips";
import { RuleList, allRules } from "./LobbyRules";

export function Rules({ onBack, onLicenses }: { onBack: () => void; onLicenses?: () => void }) {
  const lang = gameLang();
  const rules = allRules();
  return (
    <div className="page rules-page">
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
            {TABLES.filter((tb) => !RETIRED_TABLES.has(tb.id)).map((tb) => {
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
            {/* Uzay, Çiftetelli ve Pişti masaları (2 kişilik); kelime yok, en kısa kelime "–" */}
            {(["uzay", "cifte", "pisti"] as const).flatMap((g) => matchStakes(g).map((x) => (
              <tr key={`${g}-${x.entry}`}>
                <td>{t(g === "uzay" ? "spaceTitle" : g === "pisti" ? "pistiTitle" : "ciftetelliButton")}</td>
                <td>{MATCH_SEATS[g]}</td>
                <td><Chips amount={x.entry} /></td>
                <td><Chips amount={x.prize} /></td>
                <td>{t("feeSec", { n: MATCH_TURN_SECONDS })}</td>
                <td>–</td>
              </tr>
            )))}
            {TAVLA_STAKES.map((x) => (
              <tr key={`tavla-${x.entry}`}>
                <td>{t("tavlaTitle")}</td>
                <td>2</td>
                <td><Chips amount={x.entry} /></td>
                <td><Chips amount={x.prize} /></td>
                <td>{t("feeSec", { n: TAVLA_TURN_SECONDS })}</td>
                <td>–</td>
              </tr>
            ))}
            {BATAK_STAKES.map((x) => (
              <tr key={`batak-${x.entry}`}>
                <td>{t("batakTitle")}</td>
                <td>4</td>
                <td><Chips amount={x.entry} /></td>
                <td><Chips amount={x.prize} /></td>
                <td>{t("feeSec", { n: MATCH_TURN_SECONDS })}</td>
                <td>–</td>
              </tr>
            ))}
            {(["okTitle", "ok101Title"] as const).flatMap((k) => NUM_OKEY_STAKES.map((x) => (
              <tr key={`${k}-${x.entry}`}>
                <td>{t(k)}</td>
                <td>4</td>
                <td><Chips amount={x.entry} /></td>
                <td><Chips amount={x.prize} /></td>
                <td>{t("feeSec", { n: MATCH_TURN_SECONDS })}</td>
                <td>–</td>
              </tr>
            )))}
          </tbody>
        </table>
      </div>
      <h2>{t("howTitle")}</h2>
      <ul className="rules">
        <li>{t("how_1")}</li>
        <li>{t("how_2", { sosyete: SOSYETE_OPEN_NEED })}</li>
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
