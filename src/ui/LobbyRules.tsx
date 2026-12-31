/**
 * Oyun kuralları: kural maddeleri (Kurallar sayfası ve masa karşılama kartları ortak kullanır)
 * ve karşılama kartındaki "📖 Oyun kuralları" bağlantısı + penceresi (Uzay ve Çiftetelli'deki gibi).
 */
import { useState } from "react";
import { RULES } from "../game/engine";
import { SOSYETE_OPEN_NEED, TOP_SCORER_BONUS_RATE } from "../economy/tables";
import { gameLang, type LangCode } from "../game/lang";
import { JOKER_COUNT, letterTileTotal, letterValue } from "../game/tiles";
import { t, type StringKey } from "../i18n";
import { TABLE_ENTRY, TABLE_PRIZE, TABLE_TURN_SECONDS } from "../economy/config";

/** Kural sayfasındaki örnek kelime (oyun dilinde). */
const EXAMPLE: Record<LangCode, string> = {
  tr: "KALEM", en: "TABLE", de: "TISCH", fr: "TABLE", es: "MESA", it: "TAVOLO", pt: "MESA",
};

/** Word Okey kuralları (masalar, başarı oranı, sohbet vb. dahil; Düello, Uzay ve Çiftetelli hariç). */
export function wordOkeyRules(): string[] {
  const lang = gameLang();
  const word = EXAMPLE[lang.code];
  const letters = [...word];
  const example = `${word} = ${letters.map(letterValue).join(" + ")} = ${letters.reduce((s, l) => s + letterValue(l), 0)}`;
  const first = lang.alphabet.slice(0, 3).map((l, i) => `${l}=${i + 1}`).join(", ") +
    ` … ${lang.alphabet[lang.alphabet.length - 1]}=${lang.alphabet.length}`;
  return [
    t("rule_tiles", { letters: letterTileTotal(), jokers: JOKER_COUNT }),
    t("rule_values", { first, example }),
    t("rule_deal", { hand: RULES.handSize, hand1: RULES.handSize + 1 }),
    t("rule_turn"),
    t("rule_word"),
    t("rule_same", { example: `KKK = ${letterValue("K")} + ${letterValue("K")} + ${letterValue("K")} = ${3 * letterValue("K")}` }),
    t("rule_run", { example: `ABC = ${letterValue("A")} + ${letterValue("B")} + ${letterValue("C")} = ${letterValue("A") + letterValue("B") + letterValue("C")}` }),
    t("rule_open", { need: RULES.openThreshold, sosyete: SOSYETE_OPEN_NEED }),
    t("rule_after"),
    t("rule_joker"),
    t("rule_finish"),
    t("rule_timer", { n: TABLE_TURN_SECONDS }),
    t("rule_winner"),
    t("rule_bonus", { entry: TABLE_ENTRY, prize: TABLE_PRIZE, bonus: Math.floor(TABLE_PRIZE * TOP_SCORER_BONUS_RATE) }),
    t("rule_nowinner"),
    t("rule_pro"),
    t("rule_rate"),
    t("rule_sosyete_chat"),
    t("rule_rate_ozel"),
    t("rule_rate_carli"),
    t("rule_rate_high"),
    `${t("rule_leaders")} ${t("leadersPistiRule")}`,
    t("rule_chat"),
    t("rule_friends"),
    t("rule_free"),
    t("rule_idle"),
  ];
}

/** Bütün kurallar (Kurallar sayfası). */
/** Bir oyunun tanıtım metninden kural maddesi ("Oyun: …"; son satırdaki "İyi eğlenceler" atılır). */
const introRule = (title: StringKey, text: StringKey) => `${t(title)}: ${t(text).split("\n").slice(0, -1).join(" ")}`;
/**
 * Kurallar sayfası: Word Okey, Uzay, Çiftetelli, Pişti, Tavla, Batak, Okey ve 101 Okey.
 * Word 101 masaları ana menüden kaldırıldığı için (Aralık 2026) kuralları da listeden çıktı.
 */
export const allRules = () => [
  ...wordOkeyRules(), t("rule_uzay"), t("rule_cifte"),
  introRule("pistiTitle", "pistiIntroText"), introRule("tavlaTitle", "tavlaIntroText"), introRule("batakTitle", "batakIntroText"),
  introRule("okTitle", "okIntroText"), introRule("ok101Title", "ok101IntroText"),
];

/** Numaralı kural listesi; "Başlık: metin" maddelerinde başlık kalın. */
export function RuleList({ items }: { items: string[] }) {
  return (
    <ol className="rules">
      {items.map((r, i) => {
        const [head, ...rest] = r.split(": ");
        return <li key={i}>{rest.length ? <><b>{head}:</b> {rest.join(": ")}</> : r}</li>;
      })}
    </ol>
  );
}

/** Karşılama kartındaki "📖 Oyun kuralları" bağlantısı; onOpen verilmezse Word Okey kuralları pencerede açılır. */
export function LobbyRulesLink({ onOpen }: { onOpen?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="link ct-rules-link" onClick={() => (onOpen ? onOpen() : setOpen(true))}>📖 {t("ctRules")}</button>
      {open && (
        <div className="modal-bg duel-intro-bg" onClick={() => setOpen(false)}>
          <div className="modal duel-intro lobby-rules" role="dialog" aria-label={t("ctRules")} onClick={(e) => e.stopPropagation()}>
            <h3>📖 {t("ctRules")}</h3>
            <RuleList items={wordOkeyRules()} />
            <div className="modal-actions"><button type="button" className="primary lobby-rules-ok" onClick={() => setOpen(false)}>{t("duelIntroOk")}</button></div>
          </div>
        </div>
      )}
    </>
  );
}
