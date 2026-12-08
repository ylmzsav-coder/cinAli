/**
 * Uzay: 8 gezegen + Güneş, Ay, Yıldız (11 per) + Astronot (joker); 11 peri ilk dizen kazanır.
 * Masa, ıstaka, sürükle-bırak, süre ve ödeme Çifte Telli ile ortaktır (MatchGame).
 */
import { MatchGame, RACK_SLOTS, type Home, type TileProps, type Variant } from "./CifteTelli";
import { SYMBOLS, symName, TARGET, type Sym, type UState, type UTile, autoStep, botStep, discardUzay, distinctCount, newUzay, VERSION } from "../uzay/engine";
import { SymArt, UzayIcon } from "../uzay/art";
import type { Settings } from "../storage";
import { uiLang } from "../i18n";

export function SymTile({ tile, selected, onClick, small, paired, extra, onPointerDown }: TileProps) {
  const sym = tile.fig as Sym;
  const name = symName(sym, uiLang());
  return (
    <button type="button" className={`ct-tile uz-tile uz-${sym} ${selected ? "sel" : ""} ${small ? "small" : ""} ${paired ? "paired" : ""} ${extra ?? ""}`} onClick={onClick} onPointerDown={onPointerDown} data-id={tile.id} aria-label={name} aria-pressed={selected}>
      {sym === "astronaut" && <span className="uz-joker-j" aria-hidden="true">J</span>}
      <span className="ct-art"><SymArt sym={sym} /></span>
      <span className="ct-name">{name}</span>
    </button>
  );
}

const order = (x: UTile) => SYMBOLS.indexOf(x.fig as Sym);

/** Istakayı dizer: önce her sembolden birer taş (gezegen sırasıyla), sonra Astronot (joker), sonra fazlalar. */
function sortRack(rack: UTile[]): UTile[] {
  const seen = new Set<string>();
  const first: UTile[] = [];
  const extra: UTile[] = [];
  for (const x of rack.slice().sort((a, b) => order(a) - order(b))) {
    if (x.fig !== "astronaut" && seen.has(x.fig!)) extra.push(x);
    else { seen.add(x.fig!); first.push(x); }
  }
  return first.concat(extra);
}

/** Dizilenler: her farklı sembolün bir taşı ve Astronotlar (joker) yeşil çerçeveli. */
function highlighted(rack: UTile[]): Set<number> {
  const seen = new Set<string>();
  const out = new Set<number>();
  for (const x of rack) if (x.fig === "astronaut" || !seen.has(x.fig!)) { seen.add(x.fig!); out.add(x.id); }
  return out;
}

/**
 * Gölgeli ıstaka (9 sütun × 2 sıra): solda 8 gezegen 4 üstte 4 altta, sağ üstte Güneş, Ay, Yıldız,
 * Astronot jokerdir, sabit yeri yoktur. Kalan yuvalar Astronot ve fazla taşlar için boştur.
 */
const HOME_SLOTS: Record<string, number[]> = {
  mercury: [0], venus: [1], world: [2], mars: [3],
  jupiter: [9], saturn: [10], uranus: [11], neptune: [12],
  sun: [6], moon: [7], star: [8], // Astronot joker: sabit yeri yok, ilk boş yuvaya oturur
};
export const UZAY_HOME: Home = {
  ghosts: Array.from({ length: RACK_SLOTS }, (_, i) => Object.keys(HOME_SLOTS).find((k) => HOME_SLOTS[k][0] === i) ?? null),
  slotsFor: (fig) => HOME_SLOTS[fig] ?? [],
};

type S = Variant["newGame"] extends (...a: never[]) => infer R ? R : never;

export const UZAY: Variant = {
  id: "uzay", saveKey: "wordokey.uzay", stakeKey: "wordokey.uzayStake", introKey: "wordokey.uzayIntroHide", version: VERSION,
  Icon: UzayIcon,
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
};

export function Uzay(p: { settings: Settings; onBack: () => void; onShop: () => void }) {
  return <MatchGame variant={UZAY} {...p} />;
}
