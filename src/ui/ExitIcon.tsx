/**
 * Kare Çıkış simgesi (özgün SVG): parlak kırmızı çerçeve, ince gümüş halka, parlak siyah zemin;
 * ortada beyaz kapı kasası ve dışarı çıkan beyaz ok.
 */
export function ExitIcon({ size = "1em" }: { size?: string }) {
  return (
    <svg className="exit-ico" viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
      <defs>
        <linearGradient id="exitRed" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ff5a4e" />
          <stop offset="0.5" stopColor="#d4140c" />
          <stop offset="1" stopColor="#8e0a05" />
        </linearGradient>
        <linearGradient id="exitSilver" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#9a9a9a" />
        </linearGradient>
        <linearGradient id="exitBlack" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4a4a4a" />
          <stop offset="0.48" stopColor="#1c1c1c" />
          <stop offset="0.52" stopColor="#050505" />
          <stop offset="1" stopColor="#000000" />
        </linearGradient>
      </defs>
      {/* kırmızı çerçeve */}
      <rect x="2" y="2" width="96" height="96" rx="20" fill="url(#exitRed)" />
      {/* gümüş halka */}
      <rect x="11" y="11" width="78" height="78" rx="13" fill="url(#exitSilver)" />
      {/* siyah zemin */}
      <rect x="14" y="14" width="72" height="72" rx="11" fill="url(#exitBlack)" />
      {/* üst parlaklık */}
      <path d="M16 26 Q16 16 26 16 H74 Q84 16 84 26 V44 Q50 54 16 44 Z" fill="#ffffff" opacity="0.12" />
      {/* kapı kasası: sağı açık köşeli ayraç */}
      <path d="M56 32 V28 H32 V72 H56 V68" fill="none" stroke="#ffffff" strokeWidth="5.5" strokeLinecap="square" />
      {/* dışarı çıkan ok */}
      <path d="M44 46 H60 V38 L74 50 L60 62 V54 H44 Z" fill="#ffffff" />
    </svg>
  );
}
