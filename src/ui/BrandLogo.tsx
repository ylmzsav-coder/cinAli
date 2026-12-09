/**
 * Uzay Word Okey logosu: en üstte küçük renkli taşlarda "UZAY", altında renkli taşlarda "WORD",
 * en altta altın sarısı "OKEY" (uygulama simgesiyle aynı).
 */
const LETTERS: [string, string][] = [
  ["W", "#c62828"],
  ["O", "#1565c0"],
  ["R", "#e09100"],
  ["D", "#2e7d32"],
];

const UZAY: [string, string][] = [
  ["U", "#c62828"],
  ["Z", "#1565c0"],
  ["A", "#e09100"],
  ["Y", "#2e7d32"],
];

export const BRAND = "Uzay Word Okey";

export function BrandLogo({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  return (
    <div className={`brand brand-${size}`} role="img" aria-label={BRAND}>
      <div className="brand-word brand-uzay">
        {UZAY.map(([l, c], i) => (
          <span key={i} className="brand-tile" style={{ color: c }}>
            {l}
          </span>
        ))}
      </div>
      <div className="brand-word">
        {LETTERS.map(([l, c], i) => (
          <span key={i} className="brand-tile" style={{ color: c }}>
            {l}
          </span>
        ))}
      </div>
      <div className="brand-sub">OKEY</div>
    </div>
  );
}

/** Word Okey masalarının (Çayhane, Çarli, Fifty Cent, Sosyete) köşesindeki küçük yeşil "W" taşı: hepsi aynı oyun. */
export function WBadge() {
  return <span className="brand-tile w-badge" style={{ color: LETTERS[3][1] }} aria-hidden="true">W</span>;
}
