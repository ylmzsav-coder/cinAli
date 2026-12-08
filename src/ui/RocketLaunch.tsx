/**
 * Kazanma roketi (Uzay ve Çiftetelli): ıstakanın ortasından ekranın üstüne doğru ateş sesi ve kazandınız müziğiyle roket fırlar;
 * uçuş bitince onDone çağrılır (ardından çipler Kumbara'ya akar). Roket özgün SVG çizimidir.
 */
import { useEffect, useLayoutEffect, useState, type CSSProperties } from "react";
import { rocketSound } from "../feedback";
import { playWin } from "../jingles";

export const ROCKET_MS = 2300;

export function RocketArt() {
  return (
    <svg viewBox="0 0 100 190" width="100%" height="100%" aria-hidden="true">
      <defs>
        <linearGradient id="rk-body" x1="0" x2="1">
          <stop offset="0" stopColor="#c9ced6" /><stop offset="0.35" stopColor="#ffffff" /><stop offset="0.7" stopColor="#eef1f5" /><stop offset="1" stopColor="#a9b0bb" />
        </linearGradient>
        <linearGradient id="rk-red" x1="0" x2="1">
          <stop offset="0" stopColor="#a3121b" /><stop offset="0.4" stopColor="#ff3b3b" /><stop offset="1" stopColor="#b5141e" />
        </linearGradient>
        <radialGradient id="rk-glass" cx="0.4" cy="0.35" r="0.7">
          <stop offset="0" stopColor="#bdf3ff" /><stop offset="0.45" stopColor="#2f9bff" /><stop offset="1" stopColor="#0b3f9c" />
        </radialGradient>
        <radialGradient id="rk-fire" cx="0.5" cy="0.15" r="0.9">
          <stop offset="0" stopColor="#fffbe0" /><stop offset="0.3" stopColor="#ffd84a" /><stop offset="0.7" stopColor="#ff7a1a" /><stop offset="1" stopColor="#ff3d00" stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* ateş */}
      <g className="rk-flame">
        <path d="M36 128 C34 150 44 172 50 188 C56 172 66 150 64 128 Z" fill="url(#rk-fire)" />
        <path d="M43 128 C42 142 47 156 50 166 C53 156 58 142 57 128 Z" fill="#fff6c2" opacity="0.9" />
      </g>
      {/* yan kanatlar */}
      <path d="M28 82 C14 92 10 112 12 136 L30 118 Z" fill="url(#rk-red)" />
      <path d="M72 82 C86 92 90 112 88 136 L70 118 Z" fill="url(#rk-red)" />
      {/* gövde */}
      <path d="M50 6 C74 26 76 70 72 120 L28 120 C24 70 26 26 50 6 Z" fill="url(#rk-body)" stroke="#8d95a1" strokeWidth="0.8" />
      {/* burun */}
      <path d="M50 6 C62 16 68 28 70 40 L30 40 C32 28 38 16 50 6 Z" fill="url(#rk-red)" />
      {/* kuşak ve lomboz */}
      <rect x="27.5" y="58" width="45" height="5" fill="#b9a27a" opacity="0.8" />
      <circle cx="50" cy="61" r="13" fill="#c99a52" stroke="#8a6526" strokeWidth="1" />
      <circle cx="50" cy="61" r="10" fill="url(#rk-glass)" />
      <ellipse cx="46" cy="57" rx="4" ry="2.4" fill="#fff" opacity="0.75" />
      {/* alt bant ve orta kanat */}
      <path d="M28 112 L72 112 L70 124 L30 124 Z" fill="url(#rk-red)" />
      <path d="M50 88 C54 90 55 96 55 104 L54 136 L50 146 L46 136 L45 104 C45 96 46 90 50 88 Z" fill="url(#rk-red)" />
    </svg>
  );
}

/** Roket uçuşu: ıstakanın ortasından (from) ekranın üstüne. */
export function RocketLaunch({ from = ".ct-rack", sound, vibration, onDone }: { from?: string; sound?: boolean; vibration?: boolean; onDone: () => void }) {
  const [pos, setPos] = useState<{ x: number; y: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const r = document.querySelector(from)?.getBoundingClientRect();
    const h = Math.min(window.innerHeight * 0.5, 260);
    setPos({ x: r ? r.left + r.width / 2 : window.innerWidth / 2, y: r ? r.top + r.height / 2 : window.innerHeight * 0.75, h });
  }, [from]);
  useEffect(() => {
    // Roketin ateş sesiyle birlikte kazandınız müziği (fanfar ve alkış) başlar
    if (sound) { rocketSound(); playWin(); }
    if (vibration) navigator.vibrate?.([60, 40, 120, 40, 200]);
    const id = setTimeout(onDone, ROCKET_MS);
    return () => clearTimeout(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!pos) return null;
  const style = { left: pos.x, top: pos.y, "--rk-h": `${pos.h}px`, "--rk-fly": `${-(pos.y + pos.h * 1.2)}px` } as CSSProperties;
  return (
    <div className="rocket-launch" style={style} aria-hidden="true">
      <div className="rk-smoke">{[0, 1, 2, 3, 4, 5, 6].map((i) => <span key={i} style={{ "--i": i } as CSSProperties} />)}</div>
      <div className="rk-ship"><RocketArt /></div>
    </div>
  );
}
