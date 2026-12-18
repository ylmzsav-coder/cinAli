import { useEffect, useRef, useState } from "react";
import { wallet } from "../economy/wallet";
import { t } from "../i18n";
import { playChipRain } from "../coinSound";
import { Chips } from "./Chips";
import { ChipShower } from "./ChipShower";
import { KumbaraIcon } from "./Kumbara";

/**
 * Kazanınca Kumbara (Word Okey oyun sonundaki gibi): çipler rakiplerin yerinden uçup
 * Kumbara'nın para deliğine düşer, bakiye ve kazanılan çip sayarak artar.
 * Ödül cüzdana eklendikten sonra gösterilir (taban = şimdiki bakiye − ödül).
 */
/** Bu olay gelince ödül sayımı anında biter (oyun anı görüntüsü alınmadan önce). */
export const WIN_COUNT_FINISH = "winkumbara-finish";

export function WinKumbara({ prize, from, sound, vibration }: { prize: number; from?: string; sound?: boolean; vibration?: boolean }) {
  const base = useRef(Math.max(0, wallet.snapshot.balance - prize)).current;
  const [shown, setShown] = useState(0);
  const [shower, setShower] = useState(true);
  useEffect(() => {
    if (sound) playChipRain(0.25);
    if (vibration) navigator.vibrate?.([30, 40, 30, 40, 30, 40, 30, 60, 30, 80, 60]);
    const start = performance.now() + 700, dur = 1900;
    let raf = 0;
    const step = (now: number) => {
      const k = Math.max(0, Math.min(1, (now - start) / dur));
      setShown(Math.round(prize * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    // Oyun anı paylaşılırken sayım hemen bitirilir: resimde ara değer (59.881 gibi) değil tam ödül görünsün
    const finish = () => { cancelAnimationFrame(raf); setShown(prize); };
    window.addEventListener(WIN_COUNT_FINISH, finish);
    return () => { cancelAnimationFrame(raf); window.removeEventListener(WIN_COUNT_FINISH, finish); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="win-kumbara">
      <div className="win-kumbara-title">🏆 {t("youWon")}</div>
      <div className="win-kumbara-box win-target">
        <KumbaraIcon size="4.2em" />
        <span className="win-kumbara-text">
          <span className="kumbara-label">{t("kumbara")}</span>
          <Chips amount={base + shown} big icon={null} />
        </span>
      </div>
      <div className="win-kumbara-plus">{t("chipsWon", { n: shown })}</div>
      {shower && <ChipShower target=".win-target .kumbara-icon" from={from} onDone={() => setShower(false)} />}
    </div>
  );
}
