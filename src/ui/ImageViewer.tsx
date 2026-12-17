import { useRef, useState, type PointerEvent } from "react";
import { t } from "../i18n";

/**
 * Tam ekran resim görüntüleyici (Akış'taki resimler): resim ekrana sığdırılır; iki parmakla
 * büyütülür/küçültülür, büyükken tek parmakla kaydırılır, çift dokunuşla 2,5 kat büyür ya da geri döner.
 * Kapatma: ✕, resmin dışındaki boşluğa dokunma ya da Android geri tuşu (.modal-bg).
 */
const MAX = 5;

export function ImageViewer({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const [view, setView] = useState({ s: 1, x: 0, y: 0 });
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const start = useRef<{ d: number; s: number; cx: number; cy: number; x: number; y: number } | null>(null);
  const lastTap = useRef(0);
  const moved = useRef(false);

  const clamp = (v: { s: number; x: number; y: number }) => {
    const s = Math.min(MAX, Math.max(1, v.s));
    if (s === 1) return { s, x: 0, y: 0 };
    // Resim ekrandan fazla kaymasın
    const lx = (window.innerWidth * (s - 1)) / 2, ly = (window.innerHeight * (s - 1)) / 2;
    return { s, x: Math.min(lx, Math.max(-lx, v.x)), y: Math.min(ly, Math.max(-ly, v.y)) };
  };

  const down = (e: PointerEvent<HTMLDivElement>) => {
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved.current = false;
    const list = [...pts.current.values()];
    if (list.length === 2) {
      const [a, b] = list;
      start.current = { d: Math.hypot(a.x - b.x, a.y - b.y), s: view.s, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, x: view.x, y: view.y };
    } else if (list.length === 1) {
      start.current = { d: 0, s: view.s, cx: e.clientX, cy: e.clientY, x: view.x, y: view.y };
    }
  };

  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!pts.current.has(e.pointerId) || !start.current) return;
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const list = [...pts.current.values()];
    const st = start.current;
    if (list.length >= 2 && st.d > 0) {
      const [a, b] = list;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      moved.current = true;
      setView(clamp({ s: (st.s * d) / st.d, x: st.x + cx - st.cx, y: st.y + cy - st.cy }));
    } else if (list.length === 1 && view.s > 1) {
      const dx = e.clientX - st.cx, dy = e.clientY - st.cy;
      if (Math.abs(dx) + Math.abs(dy) > 4) moved.current = true;
      setView(clamp({ s: view.s, x: st.x + dx, y: st.y + dy }));
    }
  };

  const up = (e: PointerEvent<HTMLDivElement>) => {
    pts.current.delete(e.pointerId);
    const rest = [...pts.current.values()];
    // İki parmaktan biri kalkınca kalan parmakla kaydırma sürer
    start.current = rest.length === 1 ? { d: 0, s: view.s, cx: rest[0].x, cy: rest[0].y, x: view.x, y: view.y } : null;
    if (rest.length || moved.current) return;
    // Çift dokunuş: büyüt / geri döndür
    const now = Date.now();
    if (now - lastTap.current < 300) {
      lastTap.current = 0;
      setView((v) => (v.s > 1 ? { s: 1, x: 0, y: 0 } : { s: 2.5, x: 0, y: 0 }));
    } else lastTap.current = now;
  };

  return (
    <div className="modal-bg img-viewer" role="dialog" aria-label={alt} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="img-viewer-stage" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onClick={(e) => { if (e.target === e.currentTarget && view.s === 1 && !moved.current) onClose(); }}>
        <img src={src} alt={alt} draggable={false}
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})` }} />
      </div>
      <button type="button" className="img-viewer-x" onClick={onClose} aria-label={t("close")}>✕</button>
    </div>
  );
}
