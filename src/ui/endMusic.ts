import { useEffect, useRef } from "react";
import { playLose, playWin, stopJingle } from "../jingles";

/**
 * Oyun sonu müziği bütün oyunlarda aynı: kazanana fanfar, kaybedene kısa hüzünlü melodi; berabere bitince çalmaz.
 * Açılışta zaten bitmiş bir oyun varsa çalmaz. won: kazandı mı (oyun sürerken ya da berabere: null).
 */
export function useEndMusic(over: boolean, won: boolean | null, sound: boolean) {
  const was = useRef(over);
  useEffect(() => {
    const fresh = over && !was.current;
    if (!over && was.current) stopJingle();
    was.current = over;
    if (fresh && sound && won !== null) { if (won) playWin(); else playLose(); }
  }, [over]); // eslint-disable-line react-hooks/exhaustive-deps
}
