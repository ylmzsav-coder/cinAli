import { useLayoutEffect, useRef, useState } from "react";
import { dealSound } from "../feedback";

/** Dağıtım animasyonunda iki taş arasındaki süre (ms). */
export const DEAL_STEP_MS = 70;
/** Bir taşın ıstakaya inme süresi (ms). */
export const DEAL_TILE_MS = 380;

/** Bu oturumda dağıtımı gösterilmiş eller (aynı el yeniden açılınca animasyon tekrarlanmaz). */
const shown = new Set<string>();

/**
 * Yeni elin başında ıstaka boş görünür, taşlar sırayla ıstakaya dizilir.
 * key: elin kimliği (null = yeni el değil, animasyon yok); count: ıstakadaki taş sayısı;
 * sound: açıksa her taş ıstakaya oturunca taş sesi çıkar.
 * Otomatik testlerde (navigator.webdriver) animasyon kapalıdır: taş konumlarını ölçen denetimler etkilenmesin.
 */
export function useDealAnimation(key: string | null, count: number, sound = false,
  opts: { stepMs?: number; tileMs?: number; play?: (count: number, stepMs: number, landMs: number) => void } = {}): boolean {
  const step = opts.stepMs ?? DEAL_STEP_MS, land = opts.tileMs ?? DEAL_TILE_MS;
  const [dealing, setDealing] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useLayoutEffect(() => {
    if (!key || shown.has(key)) return;
    shown.add(key);
    if (typeof navigator !== "undefined" && navigator.webdriver && !(window as { __dealAnim?: boolean }).__dealAnim) return;
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    setDealing(true);
    if (sound) (opts.play ?? dealSound)(count, step, Math.round(land * 0.7));
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setDealing(false), count * step + land + 150);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => () => window.clearTimeout(timer.current), []);
  return dealing;
}

/** Dağıtım sırasında taşın gecikmesi (CSS değişkeni). */
export const dealStyle = (order: number, stepMs = DEAL_STEP_MS) => ({ "--deal-delay": `${order * stepMs}ms` }) as React.CSSProperties;
