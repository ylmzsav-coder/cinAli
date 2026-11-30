import { useId } from "react";

/** Sosyete simgesi: tamamen siyah fötr silindir şapka (özgün çizim, kırmızı kuşak yok). */
export function TopHatIcon({ size = "1.2em" }: { size?: string }) {
  const g = `hat-${useId().replace(/:/g, "")}`;
  return (
    <svg className="top-hat-icon" viewBox="0 0 64 56" width={`calc(${size} * 1.14)`} height={size} aria-hidden focusable="false"
      style={{ verticalAlign: "-0.18em" }}>
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#2b2b2e" />
          <stop offset="0.35" stopColor="#4a4a50" />
          <stop offset="1" stopColor="#0e0e10" />
        </linearGradient>
      </defs>
      {/* Gövde */}
      <path d="M15 8 Q15 4 32 4 Q49 4 49 8 L47 44 L17 44 Z" fill={`url(#${g})`} stroke="#000" strokeWidth="1.2" />
      {/* Tepe */}
      <ellipse cx="32" cy="7" rx="17" ry="3.6" fill="#3a3a40" stroke="#000" strokeWidth="1" />
      {/* Siyah ipek kuşak (hafif parlak) */}
      <path d="M17.5 34 L46.5 34 L46 42 L18 42 Z" fill="#111" />
      <path d="M18 35 L46 35" stroke="#555" strokeWidth="0.9" opacity="0.7" />
      {/* Kenar (siperlik) */}
      <path d="M3 46 Q8 41 17 42.5 L47 42.5 Q56 41 61 46 Q56 52 32 52 Q8 52 3 46 Z" fill={`url(#${g})`} stroke="#000" strokeWidth="1.2" />
      {/* Parlama */}
      <path d="M21 10 L20 32" stroke="#fff" strokeWidth="1.6" opacity="0.18" strokeLinecap="round" />
    </svg>
  );
}
