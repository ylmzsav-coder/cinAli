/**
 * Uzay: 8 gezegen + Güneş, Ay, Yıldız + Astronot, Uzaylı, Mekik (14 per) + Yıldırım (joker); 14 peri ilk dizen kazanır.
 * Masa, ıstaka, sürükle-bırak, süre ve ödeme ortak çek-at ekranındadır (MatchGame).
 */
import { MatchGame, type Home, type TileProps, type Variant } from "./MatchGame";
import { SYMBOLS, symName, TARGET, type Sym, type UState, type UTile, autoStep, botStep, discardUzay, distinctCount, helps, newUzay, VERSION } from "../uzay/engine";
import { SymArt } from "../uzay/art";
import { t, uiLang } from "../i18n";

export function SymTile({ tile, selected, onClick, small, paired, extra, onPointerDown }: TileProps) {
  const sym = tile.fig as Sym;
  // Çiftetelli BOŞ taşı: beyaz, resimsiz, yalnızca siyah yazıyla BOŞ (işe yaramaz taş)
  if ((tile.fig as string) === "blank") {
    return (
      <button type="button" className={`ct-tile uz-tile uz-blank ${selected ? "sel" : ""} ${small ? "small" : ""} ${extra ?? ""}`} onClick={onClick} onPointerDown={onPointerDown} data-id={tile.id} aria-label={t("cfBlank")} aria-pressed={selected}>
        <span className="uz-blank-word">{t("cfBlank")}</span>
      </button>
    );
  }
  // Çiftetelli jokeri de Uzay jokeriyle aynı YILDIRIM taşıdır (önce yıldızdı; Uzay'da yıldız sıradan taş olduğu için karışıyordu)
  const cfJoker = (tile.fig as string) === "jstar";
  const art: Sym = cfJoker ? "bulb" : sym;
  const joker = sym === "bulb" || cfJoker;
  const name = symName(art, uiLang());
  return (
    <button type="button" className={`ct-tile uz-tile uz-${cfJoker ? "bulb uz-jstar" : sym} ${selected ? "sel" : ""} ${small ? "small" : ""} ${paired ? "paired" : ""} ${extra ?? ""}`} onClick={onClick} onPointerDown={onPointerDown} data-id={tile.id} aria-label={name} aria-pressed={selected}>
      {joker && <span className="uz-joker-j" aria-hidden="true">J</span>}
      {joker && <span className="uz-joker-j bl" aria-hidden="true">J</span>}
      <span className="ct-art"><SymArt sym={art} /></span>
      <span className={`ct-name ${name.length > 7 ? "long" : ""}`}>{name}</span>
    </button>
  );
}

const order = (x: UTile) => SYMBOLS.indexOf(x.fig as Sym);

/** Istakayı dizer: önce her figürden birer taş (sırasıyla), sonra joker (yıldırım), sonra fazlalar. */
function sortRack(rack: UTile[]): UTile[] {
  const seen = new Set<string>();
  const first: UTile[] = [];
  const extra: UTile[] = [];
  for (const x of rack.slice().sort((a, b) => order(a) - order(b))) {
    if (x.fig !== "bulb" && seen.has(x.fig!)) extra.push(x);
    else { seen.add(x.fig!); first.push(x); }
  }
  return first.concat(extra);
}

/** Dizilenler: her farklı figürün bir taşı ve jokerler (yıldırım) çerçeveli. */
function highlighted(rack: UTile[]): Set<number> {
  const seen = new Set<string>();
  const out = new Set<number>();
  for (const x of rack) if (x.fig === "bulb" || !seen.has(x.fig!)) { seen.add(x.fig!); out.add(x.id); }
  return out;
}

/**
 * Gölgeli ıstaka (Çiftetelli gibi 12 sütun × 2 sıra = 24 yuva): solda 8 gezegen 4 üstte 4 altta; hemen yanlarında
 * üstte Güneş, Ay, Yıldız; altta Astronot, Uzaylı, Mekik. Sağdaki 10 boş yuva ("TAŞ / KOY" yazılı) fazla taşlar
 * ve joker (yıldırım) içindir; jokerin gölgesi yoktur, ilk boş yuvaya oturur.
 */
export const COLS = 12;
const HOME_SLOTS: Record<string, number[]> = {
  mercury: [0], venus: [1], world: [2], mars: [3],
  jupiter: [COLS], saturn: [COLS + 1], uranus: [COLS + 2], neptune: [COLS + 3],
  sun: [4], moon: [5], star: [6],
  astronaut: [COLS + 4], alien: [COLS + 5], shuttle: [COLS + 6],
};
const DROP_SLOTS = [7, 8, 9, 10, 11].flatMap((c) => [c, COLS + c]);
export const UZAY_HOME: Home = {
  ghosts: Array.from({ length: COLS * 2 }, (_, i) => Object.keys(HOME_SLOTS).find((k) => HOME_SLOTS[k][0] === i) ?? null),
  slotsFor: (fig) => HOME_SLOTS[fig] ?? [],
  markLines: Object.fromEntries(DROP_SLOTS.map((i) => [i, ["cfDropTop", "cfDropBottom"]])),
};

type S = Variant["newGame"] extends (...a: never[]) => infer R ? R : never;

export const UZAY: Variant = {
  id: "uzay", saveKey: "wordokey.uzay", stakeKey: "wordokey.uzayStake", introKey: "wordokey.uzayIntroHide", version: VERSION,
  seats: 2,
  cols: COLS,
  keys: { title: "spaceTitle", introTitle: "uzIntroTitle", introText: "uzIntroText", progress: "uzProgress", hintFirst: "uzHintFirst", forfeited: "uzForfeited", win: "uzWin", lost: "uzLost" },
  newGame: (n, b, seed) => newUzay(n, b, seed) as unknown as S,
  botStep: (s) => botStep(s as unknown as UState) as unknown as S,
  autoStep: (s) => autoStep(s as unknown as UState) as unknown as S,
  discard: (s, id) => discardUzay(s as unknown as UState, id) as unknown as S,
  progress: (rack) => distinctCount(rack as UTile[]),
  target: TARGET,
  sortRack: (rack) => sortRack(rack as UTile[]),
  highlighted: (rack) => highlighted(rack as UTile[]),
  Tile: SymTile,
  home: UZAY_HOME,
  // Soldakinin taşı ıstakada olmayan bir figür ya da yıldırımsa yeşil parlar
  helps: (rack, tile) => helps(rack as UTile[], tile as UTile),
  // Tek taş uyarısı: atınca dizilen per sayısı düşüyorsa (tek figür ya da yıldırım) önce sorulur
  risky: (rack, tile) => distinctCount((rack as UTile[]).filter((x) => x.id !== tile.id)) < distinctCount(rack as UTile[]),
};

export function Uzay(p: Omit<Parameters<typeof MatchGame>[0], "variant">) {
  return <MatchGame variant={UZAY} {...p} />;
}
