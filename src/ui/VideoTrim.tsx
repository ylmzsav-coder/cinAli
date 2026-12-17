/**
 * Videoyu kırp: 15 saniyeden uzun video seçilince açılır. Oyuncu çubukla paylaşılacak 15 saniyelik
 * bölümün başlangıcını seçer; bölüm önizlemede döngüyle oynar. "Kırp" ile yalnızca o bölüm
 * küçültülüp denetlenir (video.ts: inspectVideo).
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { t } from "../i18n";
import { formatDuration, trimRange, VIDEO_MAX_SEC } from "../video";

export function VideoTrim({ file, duration, onApply, onCancel }: {
  file: File;
  duration: number;
  onApply: (range: { start: number; end: number }) => void;
  onCancel: () => void;
}) {
  const [url] = useState(() => URL.createObjectURL(file));
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  const ref = useRef<HTMLVideoElement>(null);
  const [start, setStart] = useState(0);
  const range = trimRange(duration, start);
  const max = Math.floor(Math.max(0, duration - Math.min(VIDEO_MAX_SEC, duration)) * 10) / 10;

  // Başlangıç değişince önizleme o noktadan oynar; bölümün sonunda başa döner
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.currentTime = range.start;
    void v.play().catch(() => {});
  }, [range.start]);
  const onTime = () => {
    const v = ref.current;
    if (v && v.currentTime >= range.end) { v.currentTime = range.start; void v.play().catch(() => {}); }
  };

  return createPortal(
    <div className="photo-crop-bg video-trim-bg" role="dialog" aria-label={t("videoTrimTitle")} onClick={(e) => e.stopPropagation()}>
      <div className="photo-crop-top">
        <button type="button" className="photo-crop-back" onClick={onCancel} aria-label={t("cancel")}>←</button>
        <span className="photo-crop-title">{t("videoTrimTitle")}</span>
        <button type="button" className="photo-crop-apply video-trim-apply primary" onClick={() => onApply(range)}>✂️ {t("videoTrimApply")}</button>
      </div>
      <div className="photo-crop-box">
        <video ref={ref} className="video-trim-preview" src={url} playsInline muted={false} onTimeUpdate={onTime} onLoadedData={() => ref.current?.play().catch(() => {})} />
      </div>
      <div className="video-trim-bar">
        <div className="video-trim-track" aria-hidden>
          <div className="video-trim-window" style={{ left: `${(range.start / duration) * 100}%`, width: `${((range.end - range.start) / duration) * 100}%` }} />
        </div>
        <input type="range" className="video-trim-range" min={0} max={max} step={0.1} value={range.start} aria-label={t("videoTrimTitle")}
          onChange={(e) => setStart(Number(e.target.value))} />
        <div className="video-trim-times">
          <span className="video-trim-sel">{formatDuration(range.start)} – {formatDuration(range.end)}</span>
          <span className="muted">/ {formatDuration(duration)}</span>
        </div>
      </div>
      <p className="photo-crop-hint">{t("videoTrimHint", { s: VIDEO_MAX_SEC })}</p>
    </div>,
    document.body,
  );
}
