import { CINALI_SRC } from "./cinali";

/**
 * Word Uzay Okey logosu: tek sırada aynı büyüklükte renkli taşlarda "WORD UZAY", altında ortada
 * altın sarısı "OKEY".
 */
export const LETTERS: [string, string][] = [
  ["W", "#c62828"],
  ["O", "#1565c0"],
  ["R", "#e09100"],
  ["D", "#2e7d32"],
];

export const UZAY: [string, string][] = [
  ["U", "#c62828"],
  ["Z", "#1565c0"],
  ["A", "#e09100"],
  ["Y", "#2e7d32"],
];

export const BRAND = "Word Uzay Okey";

/** "OKEY"in sonundaki Cin Ali taşı (okey taşındaki çöp adam; kullanıcının isteği). */
export function CinAliTile() {
  // Logolarda elinde kurşun kalem (kullanıcının isteği; okey taşında kalemsiz)
  return <span className="brand-tile brand-cinali" aria-hidden="true"><img src={CINALI_SRC} alt="" draggable={false} /></span>;
}

export function BrandLogo({ size = "md", cinOnly = false, noCin = false, noSub = false }: { size?: "sm" | "md" | "lg"; /** OKEY yazısı yerine yalnızca ortada büyük Cin Ali taşı (profil kartı) */ cinOnly?: boolean; /** Cin Ali taşı olmadan */ noCin?: boolean; /** Yalnızca WORD UZAY taşları, OKEY yazısı yok (ana menü; kullanıcının isteği, 24.12.2026) */ noSub?: boolean }) {
  return (
    <div className={`brand brand-${size}`} role="img" aria-label={BRAND}>
      <div className="brand-row">
        <div className="brand-word">
          {LETTERS.map(([l, c], i) => (
            <span key={i} className="brand-tile" style={{ color: c }}>
              {l}
            </span>
          ))}
        </div>
        <span className="brand-gap" aria-hidden="true" />
        <div className="brand-word">
          {UZAY.map(([l, c], i) => (
            <span key={i} className="brand-tile" style={{ color: c }}>
              {l}
            </span>
          ))}
        </div>
      </div>
      {noSub ? null : cinOnly ? <div className="brand-cin-only"><CinAliTile /></div> : <div className="brand-sub">OKEY{!noCin && <CinAliTile />}</div>}
    </div>
  );
}

/** Tek satırlık logo: renkli taşlarda "WORD UZAY", yanında altın sarısı "OKEY" (Akış'taki kendi kartım). */
export function BrandLine() {
  return (
    <div className="brand brand-line" role="img" aria-label={BRAND}>
      <div className="brand-word">
        {LETTERS.map(([l, c], i) => <span key={i} className="brand-tile" style={{ color: c }}>{l}</span>)}
      </div>
      <div className="brand-word">
        {UZAY.map(([l, c], i) => <span key={i} className="brand-tile" style={{ color: c }}>{l}</span>)}
      </div>
      <div className="brand-sub">OKEY<CinAliTile /></div>
    </div>
  );
}

/** Word 101 simgesi: logodaki kırmızı W, küçük okey taşında (eski düello kılıçlarının yerine). */
export function W101Icon() {
  return <span className="brand-tile w101-ico" style={{ color: "#c62828" }} aria-hidden="true">W</span>;
}

/** Word Okey masalarının köşesindeki küçük okey taşı: beyaz zemin üzerine yeşil sayı (Çayhane 1, Çarli 2, Fifty Cent 3, Sosyete 4). */
/** Word Okey masa düğmelerinin sol üst köşesindeki "W" harf taşı (logodaki W). */
export function WCorner() {
  return <span className="brand-tile w-badge w-corner" style={{ color: LETTERS[0][1] }} aria-hidden="true">W</span>;
}

export function WBadge({ n }: { n: number }) {
  return <span className="brand-tile w-badge num-badge" style={{ color: "#1e8e3e" }} aria-hidden="true">{n}</span>;
}

/** Word 101 düğmeleri: logodaki gibi renkli küçük taşlarda "WORD", yanında "101". */
export function WordTiles() {
  return (
    <span className="w101-tiles" aria-label="Word">
      {LETTERS.map(([l, c], i) => (
        <span key={i} className="brand-tile w101-tile" style={{ color: c }} aria-hidden="true">{l}</span>
      ))}
    </span>
  );
}

/** Word 101 düğmeleri: "101" de aynı renkli küçük okey taşlarında. */
export function NumTiles() {
  const cols = ["#c62828", "#1565c0", "#2e7d32"];
  return (
    <span className="w101-tiles" aria-label="101">
      {"101".split("").map((l, i) => (
        <span key={i} className="brand-tile w101-tile" style={{ color: cols[i] }} aria-hidden="true">{l}</span>
      ))}
    </span>
  );
}
