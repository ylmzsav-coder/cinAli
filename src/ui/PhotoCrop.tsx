/**
 * Fotoğrafı ayarla: yüklemeden önce oyuncu fotoğrafı çerçeveye yerleştirir.
 * Çerçeve 2:3 dik dörtgendir (Akış kartındaki 2 × 3 cm fotoğraf); içindeki daire yuvarlak
 * profil resimlerinde görünen bölümdür. Tek parmakla sürükle, iki parmakla (ya da çubukla)
 * yakınlaştır ya da küçült, gerekirse döndür. Sonuç 256 × 384 JPEG tuvalidir.
 * Resim küçültülünce ya da kaydırılınca kalan boşluk, resmin bulanık hâliyle doldurulur.
 */
import { useEffect, useRef, useState } from "react";
import { t } from "../i18n";

export const CROP_W = 256;
export const CROP_H = 384;
const MAX_ZOOM = 4;
/** 1'in altı: resim çerçeveden küçülür (yüz daireye sığsın diye). */
export const MIN_ZOOM = 0.4;

/** Çerçeveyi resmin bulanık, biraz karartılmış hâliyle doldurur; sonra resmi yerine çizer. */
function paint(x: CanvasRenderingContext2D, s: HTMLCanvasElement, w: number, h: number, dx: number, dy: number, dw: number, dh: number) {
  const cover = Math.max(w / s.width, h / s.height);
  const cw = s.width * cover, ch = s.height * cover;
  x.save();
  x.fillStyle = "#1c1c1c";
  x.fillRect(0, 0, w, h);
  x.filter = `blur(${Math.round(w / 18)}px) brightness(0.7)`;
  x.drawImage(s, (w - cw) / 2, (h - ch) / 2, cw, ch);
  x.restore();
  x.drawImage(s, dx, dy, dw, dh);
}

/** Resmi 90° döndürülmüş bir tuvale çizer (q: çeyrek tur sayısı). */
function rotated(img: CanvasImageSource & { width: number; height: number }, q: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  const turn = ((q % 4) + 4) % 4;
  c.width = turn % 2 ? img.height : img.width;
  c.height = turn % 2 ? img.width : img.height;
  const x = c.getContext("2d")!;
  x.translate(c.width / 2, c.height / 2);
  x.rotate((turn * Math.PI) / 2);
  x.drawImage(img, -img.width / 2, -img.height / 2);
  return c;
}

type Pos = { zoom: number; ox: number; oy: number };

export function PhotoCrop({ img, onApply, onCancel }: { img: HTMLImageElement; onApply: (c: HTMLCanvasElement) => void; onCancel: () => void }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<HTMLCanvasElement>(null);
  const [turn, setTurn] = useState(0);
  const [fw, setFw] = useState(0);
  const src = useRef<HTMLCanvasElement | null>(null);
  const [pos, setPos] = useState<Pos>({ zoom: 1, ox: 0, oy: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());

  // Çerçeve boyutu: ekrana sığan en büyük 2:3 dik dörtgen
  useEffect(() => {
    const fit = () => {
      const b = boxRef.current;
      if (!b) return;
      const h = Math.min(b.clientHeight, (b.clientWidth * 3) / 2);
      setFw(Math.floor((h * 2) / 3));
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  const fh = (fw * 3) / 2;

  const base = () => (src.current ? Math.max(fw / src.current.width, fh / src.current.height) : 1);
  /** Resim serbestçe kaydırılır; yalnızca ortası çerçevenin dışına çıkamaz. */
  const clamp = (p: Pos): Pos => {
    const s = src.current;
    if (!s) return p;
    const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, p.zoom));
    const sc = base() * zoom;
    const dw = s.width * sc, dh = s.height * sc;
    return { zoom, ox: Math.min(fw - dw / 2, Math.max(-dw / 2, p.ox)), oy: Math.min(fh - dh / 2, Math.max(-dh / 2, p.oy)) };
  };

  // Döndürünce (ya da açılışta) resim ortalanır
  useEffect(() => {
    if (!fw) return;
    src.current = rotated(img as HTMLImageElement & { width: number; height: number }, turn);
    const s = src.current, sc = Math.max(fw / s.width, fh / s.height);
    setPos({ zoom: 1, ox: (fw - s.width * sc) / 2, oy: (fh - s.height * sc) / 2 });
  }, [img, turn, fw]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const c = viewRef.current, s = src.current;
    if (!c || !s || !fw) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(fw * dpr); c.height = Math.round(fh * dpr);
    const x = c.getContext("2d")!;
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.imageSmoothingQuality = "high";
    const sc = base() * pos.zoom;
    paint(x, s, fw, fh, pos.ox, pos.oy, s.width * sc, s.height * sc);
  }, [pos, fw]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Bir noktanın (çerçeve içi) yerinde kalarak yakınlaştır. */
  const zoomAt = (p: Pos, zoom: number, cx: number, cy: number): Pos => {
    const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
    const k = z / p.zoom;
    return clamp({ zoom: z, ox: cx - (cx - p.ox) * k, oy: cy - (cy - p.oy) * k });
  };

  const local = (e: { clientX: number; clientY: number }) => {
    const r = viewRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const onDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, local(e));
  };
  const onMove = (e: React.PointerEvent) => {
    const ps = pointers.current;
    const prev = ps.get(e.pointerId);
    if (!prev) return;
    const cur = local(e);
    if (ps.size === 1) {
      setPos((p) => clamp({ ...p, ox: p.ox + cur.x - prev.x, oy: p.oy + cur.y - prev.y }));
    } else if (ps.size === 2) {
      const other = [...ps.entries()].find(([id]) => id !== e.pointerId)![1];
      const d0 = Math.hypot(prev.x - other.x, prev.y - other.y), d1 = Math.hypot(cur.x - other.x, cur.y - other.y);
      if (d0 > 0) setPos((p) => zoomAt(p, p.zoom * (d1 / d0), (cur.x + other.x) / 2, (cur.y + other.y) / 2));
    }
    ps.set(e.pointerId, cur);
  };
  const onUp = (e: React.PointerEvent) => { pointers.current.delete(e.pointerId); };
  const onWheel = (e: React.WheelEvent) => {
    const c = local(e);
    setPos((p) => zoomAt(p, p.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1), c.x, c.y));
  };

  const apply = () => {
    const s = src.current;
    if (!s || !fw) return;
    const out = document.createElement("canvas");
    out.width = CROP_W; out.height = CROP_H;
    const x = out.getContext("2d")!;
    x.imageSmoothingQuality = "high";
    const k = CROP_W / fw, sc = base() * pos.zoom;
    paint(x, s, CROP_W, CROP_H, pos.ox * k, pos.oy * k, s.width * sc * k, s.height * sc * k);
    onApply(out);
  };

  return (
    <div className="photo-crop-bg" role="dialog" aria-label={t("photoAdjust")} onClick={(e) => e.stopPropagation()}>
      <div className="photo-crop-top">
        <button type="button" className="photo-crop-back" onClick={onCancel} aria-label={t("cancel")}>←</button>
        <span className="photo-crop-title">{t("photoAdjust")}</span>
        <button type="button" className="photo-crop-apply primary" onClick={apply}>{t("photoApply")}</button>
      </div>
      <div className="photo-crop-box" ref={boxRef}>
        {fw > 0 && (
          <div className="photo-crop-frame" style={{ width: fw, height: fh }}>
            <canvas ref={viewRef} style={{ width: fw, height: fh }} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onWheel={onWheel} />
            <div className="photo-crop-grid" aria-hidden />
            <div className="photo-crop-circle" style={{ width: fw, height: fw, top: (fh - fw) / 2 }} aria-hidden />
          </div>
        )}
      </div>
      <div className="photo-crop-bar">
        <span aria-hidden>➖</span>
        <input type="range" min={MIN_ZOOM} max={MAX_ZOOM} step={0.01} value={pos.zoom} aria-label={t("photoZoom")}
          onChange={(e) => setPos((p) => zoomAt(p, Number(e.target.value), fw / 2, fh / 2))} />
        <span aria-hidden>➕</span>
        <button type="button" className="photo-crop-rotate" onClick={() => setTurn((q) => q + 1)}>↻ {t("photoRotate")}</button>
      </div>
      <p className="photo-crop-hint">{t("photoAdjustHint")}</p>
    </div>
  );
}
