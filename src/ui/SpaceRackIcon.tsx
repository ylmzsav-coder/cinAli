import { SymArt } from "../uzay/art";
import { SETS, type Sym } from "../uzay/engine";
import { FIGS } from "../cifte/engine";

/**
 * Ana menü Uzay ve Çiftetelli düğmeleri: akçaağaç ıstakada bitmiş el (kullanıcının isteği, Aralık 2026).
 * Uzay: 14 farklı figür (14 per). Çiftetelli: 10 çift (20 taş), çiftler yan yana.
 */
export function SpaceRackIcon({ mode }: { mode: "uzay" | "cifte" }) {
  const rows: Sym[][][] = mode === "uzay"
    ? [[SETS.slice(0, 7) as Sym[]], [SETS.slice(7) as Sym[]]]
    : [FIGS.slice(0, 5).map((f) => [f, f] as Sym[]), FIGS.slice(5).map((f) => [f, f] as Sym[])];
  return (
    <span className={`space-rack space-rack-${mode}`} aria-hidden>
      {rows.map((row, r) => (
        <span key={r} className="space-rack-row">
          {/* Uzay: 7 taşın iki yanında boş yuvalar (1 + 7 + 2 = 10), ıstaka Çiftetelli ile aynı ölçüde (kullanıcının isteği, 25.12.2026) */}
          {mode === "uzay" && <span className="space-rack-tile space-rack-empty" />}
          {row.map((g, i) => (
            <span key={i} className="space-rack-group">
              {g.map((s, j) => <span key={j} className="space-rack-tile"><SymArt sym={s} /></span>)}
            </span>
          ))}
          {mode === "uzay" && <><span className="space-rack-tile space-rack-empty" /><span className="space-rack-tile space-rack-empty" /></>}
        </span>
      ))}
    </span>
  );
}
