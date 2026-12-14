import { useEffect, useRef } from "react";

/**
 * Pencereyi ekrana sığdırır: içerik ekran yüksekliğinden uzunsa (küçük telefon, yan ekran ya da
 * telefonun büyük yazı ayarı) pencere CSS zoom ile küçültülür; içerik değişince yeniden ölçülür.
 */
/** `open`: pencere sonradan açılıyorsa (koşullu gösterim) açıldığında yeniden ölçmek için. */
export function useFitToScreen<T extends HTMLElement>(min = 0.55, open: unknown = true) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let busy = false;
    const fit = () => {
      if (busy) return;
      busy = true;
      el.style.zoom = "";
      el.style.maxHeight = "";
      const avail = window.innerHeight * 0.94;
      const need = el.scrollHeight + (el.offsetHeight - el.clientHeight);
      const z = Math.max(min, Math.min(1, avail / need));
      if (z < 1) {
        el.style.zoom = String(z);
        el.style.maxHeight = `${Math.floor(avail / z)}px`;
      }
      requestAnimationFrame(() => { busy = false; });
    };
    fit();
    const mo = new MutationObserver(() => requestAnimationFrame(fit));
    mo.observe(el, { childList: true, subtree: true, characterData: true });
    window.addEventListener("resize", fit);
    return () => { mo.disconnect(); window.removeEventListener("resize", fit); };
  }, [min, open]);
  return ref;
}
