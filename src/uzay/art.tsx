/**
 * Uzay taş çizimleri: 8 gezegen, Güneş, Ay, Yıldız ve Astronot.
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
