import { useId } from "react";

/** Çifte Telli simgesi: özgün çizim; büyük kalp pembe, küçük kalp mavi (erkek-dişi çifti). */
export function TwoHeartsIcon({ size = "1.3em" }: { size?: string }) {
  const id = useId().replace(/:/g, "");
  const pink = `th-p-${id}`, blue = `th-b-${id}`;
  // Kalp yolu: 0..32 kutusu içinde
  const heart = "M16 29 C6 21 1 15 1 9.5 C1 5 4.5 1.5 9 1.5 C12 1.5 14.5 3.2 16 5.8 C17.5 3.2 20 1.5 23 1.5 C27.5 1.5 31 5 31 9.5 C31 15 26 21 16 29 Z";
  return (
    <svg className="hearts-icon" viewBox="0 0 48 40" width={size} height={size} aria-hidden focusable="false" style={{ verticalAlign: "-0.2em" }}>
      <defs>
        <linearGradient id={pink} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ff8ad0" />
          <stop offset="1" stopColor="#e0218a" />
        </linearGradient>
        <linearGradient id={blue} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7cc4ff" />
          <stop offset="1" stopColor="#1e63c9" />
        </linearGradient>
      </defs>
      {/* Büyük pembe kalp (sol alt) */}
      <g transform="translate(1 8) scale(1)">
        <path d={heart} fill={`url(#${pink})`} stroke="#a3125f" strokeWidth="1.2" />
        <ellipse cx="8.5" cy="8" rx="3.2" ry="2" fill="#fff" opacity="0.55" transform="rotate(-30 8.5 8)" />
      </g>
      {/* Küçük mavi kalp (sağ üst) */}
      <g transform="translate(27 1) scale(0.62)">
        <path d={heart} fill={`url(#${blue})`} stroke="#0d3f8a" strokeWidth="1.8" />
        <ellipse cx="8.5" cy="8" rx="3.2" ry="2" fill="#fff" opacity="0.55" transform="rotate(-30 8.5 8)" />
      </g>
    </svg>
  );
}
