import { useEffect, useMemo } from "react";

/**
 * Günlük çip yağmuru: ekrana altın çipler yağar, ortada hediye yazısı görünür (yaklaşık 4,5 saniye).
 * Dokunulunca ya da süre dolunca kapanır.
 */
export function ChipRain({ text, onDone }: { text: string; onDone: () => void }) {
  useEffect(() => {
    const id = setTimeout(onDone, 4500);
    return () => clearTimeout(id);
  }, [onDone]);
  // Çiplerin yeri, gecikmesi ve hızı bir kez rastgele seçilir
  const chips = useMemo(
    () => Array.from({ length: 36 }, (_, i) => ({ i, left: Math.random() * 100, delay: Math.random() * 1.8, dur: 1.6 + Math.random() * 1.4, size: 22 + Math.random() * 22 })),
    [],
  );
  return (
    <div className="chip-rain" role="status" aria-live="polite" onClick={onDone}>
      {chips.map((c) => (
        <span key={c.i} className="chip-drop" aria-hidden
          style={{ left: `${c.left}%`, animationDelay: `${c.delay}s`, animationDuration: `${c.dur}s`, width: c.size, height: c.size }} />
      ))}
      <div className="chip-rain-card">{text}</div>
    </div>
  );
}
