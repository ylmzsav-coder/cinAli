import type { ReactNode } from "react";

/**
 * Sekiz oyunun simgesi: hepsi aynı taş biçiminde (yuvarlak köşeli, aynı kenar ve gölge), içinde o oyuna özgü çizim.
 * Ana menüde, masa başlığında ve anlatım penceresinde aynı simge kullanılır. Özgün SVG'dir; hazır görsel kullanılmaz.
 */
export type GameId = "wordokey" | "okey" | "okey101" | "tavla" | "pisti" | "batak" | "uzay" | "cifte";

const CREAM = ["#fffdf4", "#efe2bf"] as const, NIGHT = ["#2b3a86", "#0d1233"] as const, PLUM = ["#7b2f8f", "#2c0d3b"] as const;
const num = (x: number, y: number, s: string, fill: string, size: number) => (
  <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontFamily="Arial, Helvetica, sans-serif" fontWeight="900" fontSize={size} fill={fill}>{s}</text>
);
const SPADE = "M0 -11 C 3 -5, 10 -1, 10 4 C 10 9, 4 10, 1.6 6.4 C 1.8 9, 2.6 10.6, 4 12 L -4 12 C -2.6 10.6, -1.8 9, -1.6 6.4 C -4 10, -10 9, -10 4 C -10 -1, -3 -5, 0 -11 Z";
const HEART = "M0 10 C -4 5, -10 2, -10 -4 C -10 -9, -3 -10.5, 0 -5 C 3 -10.5, 10 -9, 10 -4 C 10 2, 4 5, 0 10 Z";

const ART: Record<GameId, { bg: readonly [string, string]; art: ReactNode }> = {
  wordokey: { bg: CREAM, art: num(24, 25, "W", "#c62828", 28) },
  okey: { bg: CREAM, art: <>{num(24, 20, "5", "#c62828", 27)}<circle cx="24" cy="38" r="3.6" fill="#c62828" /></> },
  okey101: { bg: CREAM, art: <>{num(24, 20, "101", "#1565c0", 20)}<path d="M10 36 H38" stroke="#1565c0" strokeWidth="4" strokeLinecap="round" /></> },
  tavla: { bg: CREAM, art: (
    <>
      <path d="M7 6 L13 30 L19 6 Z M29 6 L35 30 L41 6 Z" fill="#8e3420" /><path d="M18 6 L24 30 L30 6 Z" fill="#5a3216" />
      <circle cx="16" cy="34" r="8" fill="#262626" stroke="#000" strokeWidth="1" /><circle cx="32" cy="34" r="8" fill="#fff" stroke="#7b6a45" strokeWidth="1.6" />
    </>
  ) },
  pisti: { bg: CREAM, art: (
    <>
      <g transform="rotate(-12 17 24)"><rect x="8" y="10" width="19" height="28" rx="3" fill="#fff" stroke="#9b8c66" /><g transform="translate(17.5 24) scale(.72)"><path d={HEART} fill="#c62828" /></g></g>
      <g transform="rotate(12 31 24)"><rect x="21" y="10" width="19" height="28" rx="3" fill="#fff" stroke="#9b8c66" /><g transform="translate(30.5 24) scale(.72)"><path d={HEART} fill="#c62828" /></g></g>
    </>
  ) },
  batak: { bg: CREAM, art: <g transform="translate(24 24) scale(1.5)"><path d={SPADE} fill="#151515" /></g> },
  uzay: { bg: NIGHT, art: (
    <>
      <ellipse cx="24" cy="26" rx="19" ry="5.6" fill="none" stroke="#ffb74d" strokeWidth="3" transform="rotate(-18 24 26)" />
      <circle cx="24" cy="24" r="11" fill="#7e57c2" /><circle cx="20" cy="20" r="3.4" fill="#b39ddb" />
      <path d="M6 32 A 19 5.6 -18 0 0 42 20" fill="none" stroke="#ffcc80" strokeWidth="3" />
      <circle cx="10" cy="11" r="1.4" fill="#fff" /><circle cx="38" cy="37" r="1.4" fill="#fff" />
    </>
  ) },
  cifte: { bg: PLUM, art: (
    <>
      {[15, 33].map((x) => <path key={x} d={`M${x + 3} 13 A 11 11 0 1 0 ${x + 3} 35 A 9 11 0 0 1 ${x + 3} 13 Z`} fill="#ffe082" stroke="#ffb300" strokeWidth="1" />)}
    </>
  ) },
};

let uid = 0;
export function GameIcon({ game, size = "1.6em", className = "" }: { game: GameId; size?: string; className?: string }) {
  const { bg, art } = ART[game];
  const id = `gi-${game}-${uid = (uid + 1) % 10000}`;
  return (
    <svg className={`game-icon ${className}`} viewBox="0 0 48 50" width={size} height={size} aria-hidden>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={bg[0]} /><stop offset="1" stopColor={bg[1]} /></linearGradient></defs>
      <rect x="1" y="4" width="46" height="45" rx="10" fill="rgba(0,0,0,0.35)" />
      <rect x="1.5" y="1.5" width="45" height="45" rx="10" fill={`url(#${id})`} stroke={bg === CREAM ? "#b0975d" : "#e8d9a8"} strokeWidth="2" />
      {art}
    </svg>
  );
}
