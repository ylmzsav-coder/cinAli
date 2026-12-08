/**
 * Uzay taş çizimleri: 8 gezegen, Güneş, Ay, Yıldız, Astronot, Uzaylı, Uzay Mekiği ve joker (yedi ışınlı ampul).
 * Hepsi bu projede özgün SVG olarak çizildi; dış kaynaklı görsel kullanılmaz.
 */
import type { ReactNode } from "react";
import type { Sym } from "./engine";

/** Işıklı küre: sol üstten aydınlanan, kenarı koyulaşan top. */
function Ball({ id, light, mid, dark, children, r = 34 }: { id: string; light: string; mid: string; dark: string; children?: ReactNode; r?: number }) {
  return (
    <>
      <defs>
        <radialGradient id={`uz-${id}`} cx="35%" cy="32%" r="75%">
          <stop offset="0%" stopColor={light} />
          <stop offset="55%" stopColor={mid} />
          <stop offset="100%" stopColor={dark} />
        </radialGradient>
        <clipPath id={`uz-c-${id}`}>
          <circle cx="50" cy="50" r={r} />
        </clipPath>
      </defs>
      <circle cx="50" cy="50" r={r} fill={`url(#uz-${id})`} />
      <g clipPath={`url(#uz-c-${id})`}>{children}</g>
      {/* gölge tarafı ve parıltı */}
      <circle cx="50" cy="50" r={r} fill="none" stroke="#0004" strokeWidth="1.5" />
      <ellipse cx="38" cy="33" rx="9" ry="5" fill="#fff" opacity="0.28" transform="rotate(-30 38 33)" />
    </>
  );
}

const ART: Record<Sym, () => ReactNode> = {
  mercury: () => (
    <Ball id="mercury" light="#d9dce3" mid="#9aa0ab" dark="#4d525c">
      <circle cx="40" cy="58" r="6" fill="#7d838e" /><circle cx="40" cy="58" r="4" fill="#8e94a0" />
      <circle cx="62" cy="40" r="5" fill="#7d838e" /><circle cx="62" cy="40" r="3.2" fill="#8e94a0" />
      <circle cx="58" cy="66" r="3.5" fill="#7d838e" /><circle cx="30" cy="40" r="3" fill="#7d838e" />
      <circle cx="72" cy="56" r="2.6" fill="#7d838e" /><circle cx="48" cy="30" r="2.2" fill="#7d838e" />
    </Ball>
  ),
  venus: () => (
    <Ball id="venus" light="#fff1c1" mid="#e8b350" dark="#9a5d12">
      <path d="M14 44 C 30 36, 44 50, 60 42 S 82 40, 88 46" stroke="#f7d27a" strokeWidth="5" fill="none" opacity="0.8" />
      <path d="M14 60 C 28 54, 46 66, 62 58 S 80 56, 88 62" stroke="#c98a2c" strokeWidth="4" fill="none" opacity="0.7" />
      <path d="M24 30 C 36 26, 52 34, 70 28" stroke="#fbe3a3" strokeWidth="3" fill="none" opacity="0.7" />
      <path d="M22 72 C 38 70, 52 76, 76 70" stroke="#b9761f" strokeWidth="3" fill="none" opacity="0.6" />
    </Ball>
  ),
  world: () => (
    <Ball id="world" light="#8fd3ff" mid="#2f7fd8" dark="#0d3b7a">
      <path d="M26 30 C 34 22, 46 26, 44 34 C 42 40, 50 42, 48 50 C 46 58, 36 56, 32 48 C 28 42, 20 40, 26 30 Z" fill="#43a047" />
      <path d="M56 26 C 66 24, 76 32, 72 38 C 68 42, 60 38, 58 34 Z" fill="#4caf50" />
      <path d="M58 52 C 66 48, 78 54, 76 64 C 74 74, 62 80, 56 72 C 52 66, 52 56, 58 52 Z" fill="#388e3c" />
      <path d="M30 66 C 34 64, 40 68, 38 74 C 34 78, 28 74, 30 66 Z" fill="#7cb342" />
      <path d="M18 46 C 30 42, 40 48, 52 44" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.75" />
      <path d="M50 62 C 60 58, 70 62, 84 58" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" opacity="0.7" />
    </Ball>
  ),
  mars: () => (
    <Ball id="mars" light="#f6a77a" mid="#c2552b" dark="#6b2210">
      <path d="M28 40 C 36 34, 44 40, 40 46 C 36 52, 26 48, 28 40 Z" fill="#9c3d1a" opacity="0.8" />
      <path d="M54 56 C 64 50, 76 56, 72 64 C 68 70, 56 68, 54 56 Z" fill="#9c3d1a" opacity="0.75" />
      <path d="M46 28 C 52 26, 58 30, 54 34 Z" fill="#a8461f" opacity="0.7" />
      <ellipse cx="50" cy="18" rx="12" ry="4" fill="#fbe9e0" opacity="0.85" />
    </Ball>
  ),
  jupiter: () => (
    <Ball id="jupiter" light="#fbf0dc" mid="#d8b78c" dark="#7a5b3a">
      <rect x="10" y="30" width="80" height="6" fill="#b88a5c" opacity="0.75" />
      <rect x="10" y="40" width="80" height="4" fill="#f3e2c4" opacity="0.8" />
      <rect x="10" y="48" width="80" height="7" fill="#a8774a" opacity="0.7" />
      <rect x="10" y="59" width="80" height="4" fill="#f3e2c4" opacity="0.8" />
      <rect x="10" y="66" width="80" height="6" fill="#b88a5c" opacity="0.7" />
      <ellipse cx="62" cy="58" rx="7" ry="4" fill="#c0502d" stroke="#e7a07a" strokeWidth="1" />
    </Ball>
  ),
  saturn: () => (
    <>
      {/* halkanın arka yarısı */}
      <ellipse cx="50" cy="52" rx="46" ry="13" fill="none" stroke="#c9a96e" strokeWidth="5" transform="rotate(-18 50 52)" />
      <Ball id="saturn" light="#fff6dc" mid="#e3c894" dark="#8a6a36" r={27}>
        <rect x="10" y="40" width="80" height="4" fill="#cdaa6c" opacity="0.7" />
        <rect x="10" y="52" width="80" height="5" fill="#cdaa6c" opacity="0.6" />
        <rect x="10" y="62" width="80" height="3" fill="#cdaa6c" opacity="0.6" />
      </Ball>
      {/* halkanın ön yarısı (gezegenin önünden geçer) */}
      <defs>
        <clipPath id="uz-sat-front">
          <rect x="-20" y="52" width="140" height="60" />
        </clipPath>
      </defs>
      <ellipse cx="50" cy="52" rx="46" ry="13" fill="none" stroke="#e8cf98" strokeWidth="5" transform="rotate(-18 50 52)" clipPath="url(#uz-sat-front)" />
    </>
  ),
  uranus: () => (
    <Ball id="uranus" light="#dcfbfb" mid="#6fd3d6" dark="#1f7d86">
      <rect x="10" y="38" width="80" height="5" fill="#9ae6e6" opacity="0.6" />
      <rect x="10" y="56" width="80" height="6" fill="#4bb8bf" opacity="0.5" />
    </Ball>
  ),
  neptune: () => (
    <Ball id="neptune" light="#9cc8ff" mid="#2f6be0" dark="#0b2a7a">
      <path d="M16 42 C 34 38, 56 46, 86 40" stroke="#6fa3ff" strokeWidth="4" fill="none" opacity="0.7" />
      <path d="M16 62 C 36 58, 60 66, 86 60" stroke="#1d4fb8" strokeWidth="4" fill="none" opacity="0.7" />
      <ellipse cx="38" cy="54" rx="6" ry="3.5" fill="#173f99" />
    </Ball>
  ),
  sun: () => (
    <>
      <defs>
        <radialGradient id="uz-sun" cx="45%" cy="42%" r="65%">
          <stop offset="0%" stopColor="#fffbe0" />
          <stop offset="45%" stopColor="#ffd54f" />
          <stop offset="100%" stopColor="#f57c00" />
        </radialGradient>
      </defs>
      {Array.from({ length: 12 }, (_, i) => (
        <path key={i} d="M50 6 L55 20 L45 20 Z" fill={i % 2 ? "#ffb300" : "#ffca28"} transform={`rotate(${i * 30} 50 50)`} />
      ))}
      <circle cx="50" cy="50" r="27" fill="url(#uz-sun)" />
      <circle cx="50" cy="50" r="27" fill="none" stroke="#ef6c00" strokeWidth="1.5" opacity="0.6" />
    </>
  ),
  moon: () => (
    <Ball id="moon" light="#fbfaf2" mid="#d9d6c6" dark="#8d8a7a">
      <circle cx="40" cy="40" r="7" fill="#bdb9a6" /><circle cx="60" cy="58" r="9" fill="#c4c0ad" />
      <circle cx="36" cy="64" r="4" fill="#bdb9a6" /><circle cx="64" cy="34" r="3.5" fill="#bdb9a6" />
      <circle cx="52" cy="44" r="2.4" fill="#c8c4b1" /><circle cx="72" cy="52" r="2.8" fill="#bdb9a6" />
    </Ball>
  ),
  star: () => (
    <>
      <defs>
        <radialGradient id="uz-star" cx="45%" cy="40%" r="60%">
          <stop offset="0%" stopColor="#fffde7" />
          <stop offset="60%" stopColor="#ffd600" />
          <stop offset="100%" stopColor="#ff9800" />
        </radialGradient>
      </defs>
      <path d="M50 12 L60.6 37.8 L88 39.6 L66.8 57.2 L73.6 84 L50 69.2 L26.4 84 L33.2 57.2 L12 39.6 L39.4 37.8 Z" fill="url(#uz-star)" stroke="#f57f17" strokeWidth="2" strokeLinejoin="round" />
      <path d="M44 36 L50 22 L52 34 Z" fill="#fff" opacity="0.5" />
    </>
  ),
  astronaut: () => (
    <>
      {/* sırt çantası */}
      <rect x="27" y="52" width="46" height="30" rx="8" fill="#cfd8dc" stroke="#37474f" strokeWidth="2" />
      {/* gövde */}
      <path d="M33 60 C 33 52, 67 52, 67 60 L67 86 C 67 92, 33 92, 33 86 Z" fill="#fafafa" stroke="#37474f" strokeWidth="2" />
      <rect x="42" y="64" width="16" height="10" rx="2" fill="#eceff1" stroke="#37474f" strokeWidth="1.5" />
      <circle cx="47" cy="69" r="2" fill="#e53935" /><circle cx="53" cy="69" r="2" fill="#29b6f6" />
      {/* el sallayan kol */}
      <path d="M65 62 C 74 58, 78 48, 80 40" stroke="#37474f" strokeWidth="11" fill="none" strokeLinecap="round" />
      <path d="M65 62 C 74 58, 78 48, 80 40" stroke="#fafafa" strokeWidth="7" fill="none" strokeLinecap="round" />
      <circle cx="81" cy="37" r="5" fill="#fafafa" stroke="#37474f" strokeWidth="2" />
      <path d="M35 64 C 28 68, 26 76, 28 82" stroke="#37474f" strokeWidth="11" fill="none" strokeLinecap="round" />
      <path d="M35 64 C 28 68, 26 76, 28 82" stroke="#fafafa" strokeWidth="7" fill="none" strokeLinecap="round" />
      <path d="M35 66 h6 M59 66 h6" stroke="#e53935" strokeWidth="2.5" />
      {/* kask */}
      <circle cx="50" cy="36" r="24" fill="#fafafa" stroke="#37474f" strokeWidth="2.2" />
      <rect x="22" y="30" width="6" height="12" rx="3" fill="#b0bec5" stroke="#37474f" strokeWidth="1.5" />
      <rect x="72" y="30" width="6" height="12" rx="3" fill="#b0bec5" stroke="#37474f" strokeWidth="1.5" />
      {/* vizör */}
      <defs>
        <linearGradient id="uz-visor" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#3949ab" />
          <stop offset="100%" stopColor="#0d0b2e" />
        </linearGradient>
      </defs>
      <rect x="31" y="24" width="38" height="25" rx="12" fill="url(#uz-visor)" stroke="#37474f" strokeWidth="1.8" />
      <ellipse cx="60" cy="31" rx="5" ry="2.6" fill="#fff" opacity="0.85" transform="rotate(-20 60 31)" />
      <circle cx="64" cy="38" r="1.6" fill="#fff" opacity="0.7" />
    </>
  ),
  alien: () => (
    <>
      <defs>
        <radialGradient id="uz-alien-head" cx="40%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#c5f58a" />
          <stop offset="60%" stopColor="#7ccf3a" />
          <stop offset="100%" stopColor="#3f8a17" />
        </radialGradient>
        <linearGradient id="uz-alien-suit" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#d36cf0" />
          <stop offset="100%" stopColor="#8e24aa" />
        </linearGradient>
      </defs>
      {/* ayaklar ve gövde (mor kapüşonlu) */}
      <ellipse cx="41" cy="92" rx="8" ry="4" fill="#263238" />
      <ellipse cx="59" cy="92" rx="8" ry="4" fill="#263238" />
      <path d="M36 64 C 36 58, 64 58, 64 64 L66 88 L34 88 Z" fill="url(#uz-alien-suit)" stroke="#4a148c" strokeWidth="2" />
      <path d="M44 74 h12 v7 h-12 Z" fill="#b74fd6" stroke="#4a148c" strokeWidth="1.4" />
      <path d="M36 66 C 28 70, 27 78, 29 83" stroke="#4a148c" strokeWidth="9" fill="none" strokeLinecap="round" />
      <path d="M36 66 C 28 70, 27 78, 29 83" stroke="#c45ae6" strokeWidth="5.5" fill="none" strokeLinecap="round" />
      <path d="M64 66 C 72 70, 73 78, 71 83" stroke="#4a148c" strokeWidth="9" fill="none" strokeLinecap="round" />
      <path d="M64 66 C 72 70, 73 78, 71 83" stroke="#c45ae6" strokeWidth="5.5" fill="none" strokeLinecap="round" />
      <circle cx="29" cy="85" r="3.6" fill="#7ccf3a" stroke="#2e6b10" strokeWidth="1.4" />
      <circle cx="71" cy="85" r="3.6" fill="#7ccf3a" stroke="#2e6b10" strokeWidth="1.4" />
      {/* antenler */}
      <path d="M40 18 L35 7 M60 18 L65 7" stroke="#2e6b10" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="35" cy="6" r="3.6" fill="#9be05a" stroke="#2e6b10" strokeWidth="1.4" />
      <circle cx="65" cy="6" r="3.6" fill="#9be05a" stroke="#2e6b10" strokeWidth="1.4" />
      {/* büyük yumurta baş */}
      <path d="M50 14 C 72 14, 80 30, 76 44 C 72 56, 60 62, 50 62 C 40 62, 28 56, 24 44 C 20 30, 28 14, 50 14 Z" fill="url(#uz-alien-head)" stroke="#2e6b10" strokeWidth="2" />
      {/* iri siyah gözler */}
      <ellipse cx="39" cy="40" rx="9" ry="12" fill="#111" transform="rotate(-20 39 40)" />
      <ellipse cx="61" cy="40" rx="9" ry="12" fill="#111" transform="rotate(20 61 40)" />
      <ellipse cx="36" cy="35" rx="2.6" ry="3.6" fill="#fff" opacity="0.85" transform="rotate(-20 36 35)" />
      <ellipse cx="58" cy="35" rx="2.6" ry="3.6" fill="#fff" opacity="0.85" transform="rotate(20 58 35)" />
      {/* gülümseme */}
      <path d="M45 54 Q 50 58, 55 54" stroke="#2e6b10" strokeWidth="2" fill="none" strokeLinecap="round" />
      <ellipse cx="42" cy="22" rx="8" ry="4" fill="#fff" opacity="0.25" transform="rotate(-20 42 22)" />
    </>
  ),
  shuttle: () => (
    <>
      <defs>
        <linearGradient id="uz-tank" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#8a3208" />
          <stop offset="45%" stopColor="#f07a2c" />
          <stop offset="100%" stopColor="#8a3208" />
        </linearGradient>
        <linearGradient id="uz-white" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#b0bec5" />
          <stop offset="45%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#b0bec5" />
        </linearGradient>
      </defs>
      {/* alev */}
      <path d="M34 82 Q 36 96, 38 82 Z M62 82 Q 64 96, 66 82 Z M46 86 Q 50 99, 54 86 Z" fill="#ffb300" />
      <path d="M35.5 82 Q 36 90, 36.5 82 Z M63.5 82 Q 64 90, 64.5 82 Z M48.5 86 Q 50 93, 51.5 86 Z" fill="#fff59d" />
      {/* turuncu yakıt tankı */}
      <path d="M50 4 C 60 10, 61 22, 61 30 L61 80 L39 80 L39 30 C 39 22, 40 10, 50 4 Z" fill="url(#uz-tank)" stroke="#5d1f02" strokeWidth="1.6" />
      <path d="M39 30 h22 M39 46 h22" stroke="#5d1f02" strokeWidth="1" opacity="0.6" />
      {/* yan roketler */}
      {[30, 70].map((x) => (
        <g key={x}>
          <path d={`M${x} 18 C ${x + 4} 22, ${x + 4.5} 26, ${x + 4.5} 30 L${x + 4.5} 78 L${x - 4.5} 78 L${x - 4.5} 30 C ${x - 4.5} 26, ${x - 4} 22, ${x} 18 Z`} fill="url(#uz-white)" stroke="#455a64" strokeWidth="1.4" />
          <path d={`M${x - 4.5} 34 h9 M${x - 4.5} 50 h9 M${x - 4.5} 66 h9`} stroke="#e53935" strokeWidth="1.4" />
          <path d={`M${x - 4} 78 L${x - 6} 84 L${x + 6} 84 L${x + 4} 78 Z`} fill="#78909c" stroke="#455a64" strokeWidth="1.2" />
        </g>
      ))}
      {/* mekik: gövde ve kanatlar */}
      <path d="M50 24 C 56 28, 57 36, 57 44 L57 58 L72 74 L72 80 L57 80 L57 84 L43 84 L43 80 L28 80 L28 74 L43 58 L43 44 C 43 36, 44 28, 50 24 Z" fill="url(#uz-white)" stroke="#37474f" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M28 74 L43 58 M72 74 L57 58" stroke="#263238" strokeWidth="3" strokeLinecap="round" />
      <path d="M28 80 L43 80 M57 80 L72 80" stroke="#263238" strokeWidth="2.2" />
      {/* burun ve camlar */}
      <path d="M50 24 C 54 26, 55.5 30, 56 33 L44 33 C 44.5 30, 46 26, 50 24 Z" fill="#37474f" />
      <path d="M46 36 h3 v3 h-3 Z M51 36 h3 v3 h-3 Z" fill="#263238" />
      <path d="M50 44 v34" stroke="#90a4ae" strokeWidth="1" />
      {/* dikey kuyruk */}
      <path d="M50 66 L52 84 L48 84 Z" fill="#eceff1" stroke="#37474f" strokeWidth="1.2" />
    </>
  ),
  bulb: () => (
    <>
      <defs>
        <radialGradient id="uz-bulb" cx="42%" cy="38%" r="65%">
          <stop offset="0%" stopColor="#fffde7" />
          <stop offset="45%" stopColor="#ffeb3b" />
          <stop offset="100%" stopColor="#f9a825" />
        </radialGradient>
        <linearGradient id="uz-bulb-base" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#616161" />
          <stop offset="50%" stopColor="#e0e0e0" />
          <stop offset="100%" stopColor="#616161" />
        </linearGradient>
      </defs>
      {/* yedi ışın: ampulün üstünde yelpaze gibi */}
      {[-72, -48, -24, 0, 24, 48, 72].map((a) => (
        <path key={a} d="M50 9 L46.5 1.5 Q50 -0.5 53.5 1.5 Z" transform={`rotate(${a} 50 44)`} fill="#ffd54f" stroke="#ff8f00" strokeWidth="1.2" strokeLinejoin="round" />
      ))}
      {/* cam */}
      <path d="M50 16 C 66 16, 74 28, 74 40 C 74 50, 67 56, 62 62 C 60 65, 60 68, 60 70 L40 70 C 40 68, 40 65, 38 62 C 33 56, 26 50, 26 40 C 26 28, 34 16, 50 16 Z" fill="url(#uz-bulb)" stroke="#e65100" strokeWidth="2" />
      {/* tel */}
      <path d="M44 70 L44 54 M56 70 L56 54" stroke="#8d6e63" strokeWidth="1.6" />
      <path d="M44 54 Q 46 46, 48 54 Q 50 46, 52 54 Q 54 46, 56 54" stroke="#bf360c" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <ellipse cx="40" cy="30" rx="6" ry="9" fill="#fff" opacity="0.55" transform="rotate(25 40 30)" />
      {/* duy */}
      <rect x="39" y="70" width="22" height="14" rx="2" fill="url(#uz-bulb-base)" stroke="#424242" strokeWidth="1.5" />
      <path d="M39 74.5 h22 M39 79 h22" stroke="#424242" strokeWidth="1.2" />
      <path d="M43 84 L57 84 L53 90 L47 90 Z" fill="#424242" />
    </>
  ),
};

/** Sembol çizimi (koyu uzay zemini üstünde). */
export function SymArt({ sym }: { sym: Sym }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden>
      {ART[sym]()}
    </svg>
  );
}

/** Uzay simgesi (menü düğmesi ve başlık için): halkalı küçük gezegen. */
export function UzayIcon({ size = "1.1em" }: { size?: string }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden style={{ verticalAlign: "-0.15em" }}>
      <ellipse cx="50" cy="54" rx="46" ry="13" fill="none" stroke="#ffb74d" strokeWidth="7" transform="rotate(-18 50 54)" />
      <circle cx="50" cy="50" r="27" fill="#7e57c2" />
      <circle cx="42" cy="42" r="8" fill="#b39ddb" opacity="0.7" />
      <path d="M6 64 A 46 13 -18 0 0 94 38" fill="none" stroke="#ffcc80" strokeWidth="7" />
    </svg>
  );
}
