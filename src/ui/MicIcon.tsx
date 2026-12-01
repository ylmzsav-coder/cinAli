/** Beyaz mikrofon simgesi (özgün çizim): yeşil sohbet etiketlerinde koyu emoji yerine, belirgin görünsün. */
export function MicIcon({ size = "1em", color = "#ffffff" }: { size?: string; color?: string }) {
  return (
    <svg className="mic-icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden focusable="false" style={{ verticalAlign: "-0.15em" }}>
      <rect x="8.5" y="2" width="7" height="12.5" rx="3.5" fill={color} />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" />
      <path d="M12 18v3.2M8.5 21.5h7" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
