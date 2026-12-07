/**
 * Çifte Telli figür çizimleri: 14 özgün SVG portre (7 hayvanın erkeği ve dişisi) ve Tarzan (joker).
 * Hepsi bu projede elle çizildi; dış kaynaklı görsel kullanılmaz.
 */
import type { ReactNode } from "react";
import type { FigId } from "./engine";

const INK = "#2b1a10";

/** Göz: beyaz, bebek, parıltı; dişilerde kirpik. */
function Eye({ x, y, r = 4.2, lash, dark, side }: { x: number; y: number; r?: number; lash?: boolean; dark?: boolean; side: 1 | -1 }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill={dark ? "#3a2a20" : "#fff"} />
      <circle cx={x + 0.5} cy={y + 0.6} r={r * 0.62} fill="#1d1d1d" />
      <circle cx={x + 1.5} cy={y - 0.9} r={r * 0.24} fill="#fff" />
      {lash && (
        <path d={`M${x - r} ${y - r * 0.15} Q${x} ${y - r * 1.55} ${x + r} ${y - r * 0.15} M${x + side * r * 0.95} ${y - r * 0.45} l${side * 3} -1.6 M${x + side * r * 0.55} ${y - r * 0.95} l${side * 2.2} -2.6`} stroke={INK} strokeWidth="1.5" fill="none" strokeLinecap="round" />
      )}
    </g>
  );
}

const Eyes = ({ y, dx = 8, r, lash, dark }: { y: number; dx?: number; r?: number; lash?: boolean; dark?: boolean }) => (
  <>
    <Eye x={50 - dx} y={y} r={r} lash={lash} dark={dark} side={-1} />
    <Eye x={50 + dx} y={y} r={r} lash={lash} dark={dark} side={1} />
  </>
);

/** Yıldız/diken çokgeni (aslan yelesi). */
function star(cx: number, cy: number, R: number, r: number, n: number) {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (Math.PI * i) / n - Math.PI / 2;
    const d = i % 2 ? r : R;
    pts.push(`${(cx + d * Math.cos(a)).toFixed(1)},${(cy + d * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(" ");
}

/** Sol yarıyı sağa aynalar. */
const Mirror = ({ children }: { children: ReactNode }) => (
  <>
    {children}
    <g transform="matrix(-1 0 0 1 100 0)">{children}</g>
  </>
);

/** Dişilere küçük çiçek. */
const Flower = ({ x, y, c = "#ec407a" }: { x: number; y: number; c?: string }) => (
  <g>
    {[0, 72, 144, 216, 288].map((a) => (
      <circle key={a} cx={x + 4.2 * Math.cos((a * Math.PI) / 180)} cy={y + 4.2 * Math.sin((a * Math.PI) / 180)} r="3.4" fill={c} />
    ))}
    <circle cx={x} cy={y} r="2.6" fill="#ffd54f" />
  </g>
);

const Cheeks = ({ y, dx = 14 }: { y: number; dx?: number }) => (
  <>
    <ellipse cx={50 - dx} cy={y} rx="4" ry="2.6" fill="#ff8a80" opacity="0.55" />
    <ellipse cx={50 + dx} cy={y} rx="4" ry="2.6" fill="#ff8a80" opacity="0.55" />
  </>
);

const Smile = ({ y, w = 5 }: { y: number; w?: number }) => (
  <path d={`M${50 - w} ${y} q${w} ${w * 0.8} ${w * 2} 0`} stroke={INK} strokeWidth="1.8" fill="none" strokeLinecap="round" />
);

// ---- Figürler ----

const lion = (female: boolean) => (
  <>
    {!female && <polygon points={star(50, 54, 44, 34, 14)} fill="#b8571a" />}
    {!female && <circle cx="50" cy="54" r="34" fill="#d9792b" />}
    <Mirror>
      <circle cx="31" cy={female ? 32 : 31} r="8" fill={female ? "#d9a048" : "#f0b449"} />
      <circle cx="31" cy={female ? 32 : 31} r="4" fill="#a8652a" />
    </Mirror>
    <ellipse cx="50" cy="55" rx={female ? 21 : 23} ry={female ? 25 : 22} fill={female ? "#e8b55e" : "#f5c35a"} />
    <ellipse cx="50" cy="68" rx="12" ry="9" fill="#fff1cf" />
    <Eyes y={51} lash={female} />
    <path d="M45 61 L55 61 L50 66.5 Z" fill="#6b3a1f" />
    <path d="M50 66.5 v3 M50 69.5 q-4 4 -8 1 M50 69.5 q4 4 8 1" stroke={INK} strokeWidth="1.6" fill="none" strokeLinecap="round" />
    {!female && <path d="M38 44 l8 2 M62 44 l-8 2" stroke="#8a4a18" strokeWidth="2.4" strokeLinecap="round" />}
  </>
);

const sheep = (female: boolean) => (
  <>
    {/* yün */}
    {[[30, 30], [42, 24], [58, 24], [70, 30], [24, 44], [76, 44], ...(female ? [[24, 60], [76, 60], [34, 76], [66, 76]] : [])].map(([x, y]) => (
      <circle key={`${x}-${y}`} cx={x} cy={y} r={female ? 12 : 11} fill="#f5f2ea" stroke="#d8d2c4" strokeWidth="1.2" />
    ))}
    {!female && (
      <Mirror>
        <path d="M37 37 C 18 26, 8 58, 24 63 C 34 66, 38 50, 27 49" stroke="#c49a5e" strokeWidth="7" fill="none" strokeLinecap="round" />
        <path d="M37 37 C 18 26, 8 58, 24 63" stroke="#a87c42" strokeWidth="1.4" fill="none" strokeDasharray="2 3" />
      </Mirror>
    )}
    <Mirror>
      <ellipse cx="29" cy="50" rx="8" ry="4" fill={female ? "#f2c6b4" : "#4e3b31"} transform="rotate(20 29 50)" />
    </Mirror>
    <ellipse cx="50" cy="58" rx="15" ry="21" fill={female ? "#f6dccb" : "#5d473b"} />
    <ellipse cx="50" cy="36" rx="14" ry="7" fill="#f5f2ea" />
    <Eyes y={53} dx={7} r={3.8} lash={female} />
    <ellipse cx="46.5" cy="69" rx="1.8" ry="1.2" fill={INK} />
    <ellipse cx="53.5" cy="69" rx="1.8" ry="1.2" fill={INK} />
    <path d="M46 73 q4 3 8 0" stroke={female ? INK : "#e9d8c8"} strokeWidth="1.6" fill="none" strokeLinecap="round" />
    {female && <Flower x={66} y={24} c="#f06292" />}
  </>
);

const cattle = (female: boolean) => (
  <>
    <Mirror>
      {female ? (
        <path d="M36 32 q-5 -6 -3 -12" stroke="#e8d6a8" strokeWidth="5" fill="none" strokeLinecap="round" />
      ) : (
        <>
          <path d="M34 36 C 24 34, 18 30, 18 20" stroke="#f1e6cc" strokeWidth="7" fill="none" strokeLinecap="round" />
          <path d="M18.3 26 C 18.1 24, 18 22, 18 20" stroke="#5b4a3a" strokeWidth="7" fill="none" strokeLinecap="round" />
        </>
      )}
      <ellipse cx="22" cy="44" rx="11" ry="5" fill={female ? "#f4f4f4" : "#5a2f17"} stroke={female ? "#bbb" : "none"} transform="rotate(-18 22 44)" />
      <ellipse cx="22" cy="44" rx="6" ry="2.4" fill="#f2a7a0" transform="rotate(-18 22 44)" />
    </Mirror>
    <ellipse cx="50" cy="52" rx="23" ry="27" fill={female ? "#fbfbfb" : "#6d3b1f"} stroke={female ? "#c9c9c9" : "none"} strokeWidth="1.2" />
    {female && (
      <>
        <path d="M30 40 q6 -10 14 -6 q2 8 -6 12 q-6 2 -8 -6 Z" fill="#2b2b2b" />
        <path d="M60 58 q8 -6 12 2 q-2 8 -8 8 q-6 -2 -4 -10 Z" fill="#2b2b2b" />
      </>
    )}
    {!female && <path d="M36 32 q14 8 28 0 q-6 10 -14 9 q-8 1 -14 -9 Z" fill="#4a240f" />}
    <Eyes y={50} dx={10} lash={female} />
    {!female && <path d="M36 43 l9 4 M64 43 l-9 4" stroke="#2a1205" strokeWidth="2.6" strokeLinecap="round" />}
    <ellipse cx="50" cy="69" rx="17" ry="11" fill={female ? "#f8b4b0" : "#d79b86"} />
    <ellipse cx="44" cy="68" rx="2.4" ry="3" fill="#6b3a2c" />
    <ellipse cx="56" cy="68" rx="2.4" ry="3" fill="#6b3a2c" />
    {female ? (
      <>
        <path d="M44 85 h12 l2 8 h-16 Z" fill="#f9c74f" stroke="#c99a1d" strokeWidth="1" />
        <circle cx="50" cy="94" r="2" fill="#c99a1d" />
      </>
    ) : (
      <circle cx="50" cy="78" r="5.5" fill="none" stroke="#f2c94c" strokeWidth="2.6" />
    )}
  </>
);

const chicken = (female: boolean) => (
  <>
    {!female && (
      <>
        {/* kuyruk tüyleri arkada */}
        <path d="M16 70 q-4 -26 12 -40 q-2 20 8 34 Z" fill="#1e88e5" />
        <path d="M84 70 q4 -26 -12 -40 q2 20 -8 34 Z" fill="#43a047" />
      </>
    )}
    {/* boyun tüyleri */}
    <path d={female ? "M30 74 q20 22 40 0 q-4 -14 -20 -14 q-16 0 -20 14 Z" : "M26 76 q24 26 48 0 l-6 -18 h-36 Z"} fill={female ? "#a8682f" : "#e65100"} />
    {/* ibik */}
    {(female ? [[44, 31], [51, 28], [57, 32]] : [[36, 32], [43, 24], [51, 21], [59, 24], [65, 32]]).map(([x, y]) => (
      <circle key={x} cx={x} cy={y} r={female ? 5 : 7} fill="#e53935" />
    ))}
    <circle cx="50" cy="52" r={female ? 19 : 21} fill={female ? "#c98a4b" : "#f6a33b"} />
    <Eyes y={48} dx={8} r={4} lash={female} />
    <path d="M44 55 L56 55 L50 63 Z" fill="#ffb300" stroke="#e08e00" strokeWidth="1" />
    <path d={female ? "M47 63 q3 7 6 0 Z" : "M45 63 q2 13 5 12 q3 1 5 -12 Z"} fill="#e53935" />
  </>
);

const deer = (female: boolean) => (
  <>
    {!female && (
      <Mirror>
        <path d="M40 32 L30 12 M33 19 L20 16 M31 15 L36 5 M35 24 L22 28 M24 27 L16 22" stroke="#7a4b22" strokeWidth="4.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </Mirror>
    )}
    <Mirror>
      <ellipse cx={female ? 25 : 28} cy="40" rx={female ? 12 : 10} ry="6" fill={female ? "#c98a4f" : "#a4632d"} transform={`rotate(-28 ${female ? 25 : 28} 40)`} />
      <ellipse cx={female ? 25 : 28} cy="40" rx={female ? 7 : 5.5} ry="3" fill="#f3d5b5" transform={`rotate(-28 ${female ? 25 : 28} 40)`} />
    </Mirror>
    <path d="M32 46 C 32 30, 68 30, 68 46 C 68 62, 60 82, 50 82 C 40 82, 32 62, 32 46 Z" fill={female ? "#d39657" : "#ad6b33"} />
    <ellipse cx="50" cy="73" rx="10" ry="8.5" fill="#f5e2c8" />
    <ellipse cx="50" cy="70" rx="5" ry="3.4" fill={INK} />
    <path d="M46 77 q4 3 8 0" stroke={INK} strokeWidth="1.5" fill="none" strokeLinecap="round" />
    <Eyes y={52} dx={9} lash={female} />
    {female && (
      <>
        <circle cx="40" cy="40" r="1.8" fill="#fff5e6" />
        <circle cx="60" cy="40" r="1.8" fill="#fff5e6" />
        <circle cx="50" cy="38" r="1.8" fill="#fff5e6" />
      </>
    )}
  </>
);

const gorilla = (female: boolean) => (
  <>
    <Mirror>
      <circle cx="25" cy="52" r="6" fill="#2e2e2e" />
      <circle cx="25" cy="52" r="3" fill="#6a625d" />
    </Mirror>
    <path d={female ? "M26 54 C 24 28, 76 28, 74 54 C 74 76, 64 86, 50 86 C 36 86, 26 76, 26 54 Z" : "M24 56 C 22 34, 34 14, 50 12 C 66 14, 78 34, 76 56 C 76 78, 64 88, 50 88 C 36 88, 24 78, 24 56 Z"} fill={female ? "#3f3d3b" : "#2b2a29"} />
    <path d="M32 58 C 30 44, 70 44, 68 58 C 70 74, 60 84, 50 84 C 40 84, 30 74, 32 58 Z" fill={female ? "#8a7f78" : "#6c645e"} />
    <path d="M30 46 q10 -8 20 -2 q10 -6 20 2 q-10 4 -20 2 q-10 2 -20 -2 Z" fill={female ? "#2f2d2b" : "#1c1b1a"} />
    <Eyes y={52} dx={8} r={3.6} lash={female} dark />
    <ellipse cx="50" cy="66" rx="10" ry="6" fill={female ? "#5e5550" : "#4a433e"} />
    <ellipse cx="46" cy="66" rx="2.4" ry="2" fill="#1d1d1d" />
    <ellipse cx="54" cy="66" rx="2.4" ry="2" fill="#1d1d1d" />
    <path d={female ? "M43 76 q7 4 14 0" : "M42 77 h16"} stroke="#1d1d1d" strokeWidth="2" fill="none" strokeLinecap="round" />
    {female && <Flower x={68} y={30} c="#ff7043" />}
  </>
);

const elephant = (female: boolean) => (
  <>
    <Mirror>
      <path d="M36 34 C 14 18, 2 40, 8 58 C 12 70, 26 72, 34 62 Z" fill={female ? "#a7b3be" : "#8f9ca8"} />
      <path d="M33 40 C 18 30, 10 44, 14 56 C 17 63, 26 64, 31 58 Z" fill="#e2b8b8" />
    </Mirror>
    <circle cx="50" cy="44" r="22" fill={female ? "#b1bcc6" : "#9aa7b3"} />
    {!female && (
      <Mirror>
        <path d="M42 62 q-8 6 -16 2" stroke="#fffdf2" strokeWidth="5" fill="none" strokeLinecap="round" />
      </Mirror>
    )}
    <path d={female ? "M50 52 C 50 70, 50 80, 44 88 q-4 4 -6 0" : "M50 52 C 50 72, 58 82, 68 76 q4 -3 2 -7"} stroke={female ? "#b1bcc6" : "#9aa7b3"} strokeWidth="11" fill="none" strokeLinecap="round" />
    <path d={female ? "M47 62 h6 M47 70 h6 M46 78 h6" : "M46 62 h8 M47 70 h7 M52 77 l5 -2"} stroke="#7d8a96" strokeWidth="1.3" strokeLinecap="round" />
    <Eyes y={42} dx={10} r={3.8} lash={female} />
    <Cheeks y={50} dx={15} />
    {female && <Flower x={50} y={21} c="#ab47bc" />}
  </>
);

const human = (female: boolean) => (
  <>
    {/* arka saç */}
    <path d={female ? "M22 50 C 18 20, 82 20, 78 50 C 80 70, 86 84, 80 94 L20 94 C 14 84, 20 70, 22 50 Z" : "M26 46 C 22 18, 78 18, 74 46 C 76 60, 80 70, 76 80 L24 80 C 20 70, 24 60, 26 46 Z"} fill={female ? "#2d1b12" : "#4a2c17"} />
    {/* omuzlar */}
    <path d="M18 100 C 18 82, 34 78, 50 78 C 66 78, 82 82, 82 100 Z" fill={female ? "#d69a6d" : "#c98656"} />
    {female ? (
      <path d="M30 100 C 32 88, 40 86, 50 90 C 60 86, 68 88, 70 100 Z" fill="#e8a33a" />
    ) : (
      <path d="M30 84 L70 100" stroke="#5d7a2a" strokeWidth="5" strokeLinecap="round" />
    )}
    {female && [[38, 94], [48, 97], [58, 94], [64, 98], [44, 99]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="1.8" fill="#6d3d12" />)}
    <rect x="43" y="66" width="14" height="14" rx="5" fill={female ? "#d69a6d" : "#c98656"} />
    {/* yüz */}
    <ellipse cx="50" cy="50" rx="18" ry="21" fill={female ? "#e2aa7c" : "#d69666"} />
    {/* ön saç */}
    <path d={female ? "M31 46 C 30 26, 70 26, 69 46 C 62 36, 52 32, 44 34 C 40 38, 35 42, 31 46 Z" : "M31 44 C 30 26, 70 26, 69 44 L64 36 L58 40 L52 33 L45 40 L39 34 Z"} fill={female ? "#2d1b12" : "#4a2c17"} />
    {!female && <path d="M32 40 q18 -6 36 0" stroke="#43a047" strokeWidth="3" fill="none" />}
    <path d={female ? "M38 44 q5 -2 9 0 M53 44 q5 -2 9 0" : "M37 43 l10 1 M63 43 l-10 1"} stroke={female ? "#2d1b12" : "#3a210f"} strokeWidth={female ? 1.6 : 2.4} strokeLinecap="round" fill="none" />
    <Eyes y={50} dx={7.5} r={3.6} lash={female} />
    <path d="M50 53 q-2 5 1 7" stroke="#a0623a" strokeWidth="1.6" fill="none" strokeLinecap="round" />
    {female ? (
      <path d="M44 63 q6 5 12 0 q-6 1.5 -12 0 Z" fill="#c62828" stroke="#c62828" strokeWidth="1.4" strokeLinejoin="round" />
    ) : (
      <Smile y={63} w={5} />
    )}
    {female && <Cheeks y={58} dx={11} />}
    {female && <Flower x={34} y={33} c="#e53935" />}
  </>
);

const DRAW: Record<string, (female: boolean) => ReactNode> = {
  aslan: lion, koyun: sheep, sigir: cattle, tavuk: chicken, geyik: deer, goril: gorilla, fil: elephant,
};
const BG: Record<string, string> = {
  aslan: "#fff0c2", koyun: "#dff0d8", sigir: "#d7ecd0", tavuk: "#fff3d6", geyik: "#e4efd9", goril: "#d6e8c6", fil: "#e3eef8",
};

/** Figürün tam çizimi (yuvarlak zemin + portre + cinsiyet işareti). */
export function FigArt({ fig }: { fig: FigId }) {
  const [sp, sex] = fig.split("-");
  const female = sex === "d";
  return (
    <svg viewBox="0 0 100 100" aria-hidden>
      <defs>
        <clipPath id="ct-clip">
          <circle cx="50" cy="50" r="48" />
        </clipPath>
      </defs>
      <circle cx="50" cy="50" r="48" fill={BG[sp]} />
      <g clipPath="url(#ct-clip)">{DRAW[sp](female)}</g>
      <circle cx="50" cy="50" r="48" fill="none" stroke="#0002" strokeWidth="2" />
      <circle cx="87" cy="13" r="11" fill={female ? "#e91e63" : "#1e63c9"} stroke="#fff" strokeWidth="2" />
      <text x="87" y="18" textAnchor="middle" fontSize="15" fontWeight="900" fill="#fff">{female ? "♀" : "♂"}</text>
    </svg>
  );
}

/** Tarzan (joker): her hayvanın eksik eşinin yerine geçer. Altın zemin ve yıldız işareti. */
export function JokerArt() {
  return (
    <svg viewBox="0 0 100 100" aria-hidden>
      <defs>
        <clipPath id="ct-clip-j">
          <circle cx="50" cy="50" r="48" />
        </clipPath>
      </defs>
      <circle cx="50" cy="50" r="48" fill="#ffe082" />
      <g clipPath="url(#ct-clip-j)">{human(false)}</g>
      <circle cx="50" cy="50" r="48" fill="none" stroke="#c79a00" strokeWidth="3" />
      <circle cx="87" cy="13" r="11" fill="#f9a825" stroke="#fff" strokeWidth="2" />
      <text x="87" y="18.5" textAnchor="middle" fontSize="15" fontWeight="900" fill="#fff">★</text>
    </svg>
  );
}

/** Fotoğraflı figür: public/cifte/<figür>.jpg (Wikimedia Commons, kaynaklar public/cifte/KAYNAKLAR.md). */
export function FigPhoto({ fig }: { fig: FigId }) {
  const female = fig.endsWith("-d");
  return (
    <svg viewBox="0 0 100 100" aria-hidden>
      <defs>
        <clipPath id="ct-clip-p">
          <circle cx="50" cy="50" r="48" />
        </clipPath>
      </defs>
      <circle cx="50" cy="50" r="48" fill="#cbb994" />
      <image href={`${import.meta.env.BASE_URL}cifte/${fig}.jpg`} x="2" y="2" width="96" height="96" preserveAspectRatio="xMidYMid slice" clipPath="url(#ct-clip-p)" />
      <circle cx="50" cy="50" r="48" fill="none" stroke="#0003" strokeWidth="2" />
      <circle cx="87" cy="13" r="11" fill={female ? "#e91e63" : "#1e63c9"} stroke="#fff" strokeWidth="2" />
      <text x="87" y="18" textAnchor="middle" fontSize="15" fontWeight="900" fill="#fff">{female ? "♀" : "♂"}</text>
    </svg>
  );
}
