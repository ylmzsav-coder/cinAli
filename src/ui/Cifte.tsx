/**
 * Çiftetelli: Uzay taşlarıyla 2 kişilik çift toplama oyunu. 8 gezegen + Güneş, Ay (10 figür) + Yıldız (joker) + BOŞ taş;
 * 20 taşla 10 çifti ilk dizen kazanır. Masa, ıstaka, sürükle-bırak, süre ve ödeme ortak çek-at ekranındadır (MatchGame).
 */
import { MatchGame, type Home, type Variant } from "./MatchGame";
import { SymTile } from "./Uzay";
import { CSYMBOLS, FIGS, TARGET, type CfState, type CfTile, type CSym, autoStep, botStep, discardCifte, drawCifte, takeCifte, newCifte, pairCount, VERSION } from "../cifte/engine";
import { UzayIcon } from "../uzay/art";

const JOKER = "jstar";
const BLANK = "blank";
const order = (x: CfTile) => CSYMBOLS.indexOf(x.fig as CSym);

/** Istakayı dizer: önce her figürün ilk iki taşı (sırasıyla), sonra joker (yıldırım), sonra fazlalar. */
function sortRack(rack: CfTile[]): CfTile[] {
  const n = new Map<string, number>();
  const first: CfTile[] = [];
  const extra: CfTile[] = [];
  for (const x of rack.slice().sort((a, b) => order(a) - order(b))) {
    const k = n.get(x.fig!) ?? 0;
    if (x.fig !== BLANK && (x.fig === JOKER || k < 2)) { n.set(x.fig!, k + 1); first.push(x); } else extra.push(x); // BOŞ taş en sona
  }
  return first.concat(extra);
}

/** Çerçeveli taşlar: her figürün yuvasındaki taşlar (tek ya da çift, en çok 2) ve jokerler (yıldırım). */
function highlighted(rack: CfTile[]): Set<number> {
  const by = new Map<string, CfTile[]>();
  for (const x of rack) by.set(x.fig!, [...(by.get(x.fig!) ?? []), x]);
  const out = new Set<number>();
  for (const [f, xs] of by) {
    if (f === BLANK) continue; // BOŞ taş hiçbir çifte girmez: çerçevesiz
    if (f === JOKER) xs.forEach((x) => out.add(x.id));
    else xs.slice(0, 2).forEach((x) => out.add(x.id)); // tek taş da kendi yuvasında çerçeveli; fazlası (3.) çerçevesiz
  }
  return out;
}

/**
 * Gölgeli ıstaka (12 sütun × 2 sıra): her figürün bir sütunu var, çiftin bir taşı üstte, diğeri hemen altında.
 * En sağdaki iki sütun fazla taşlar, joker ve BOŞ taşlar içindir (gölgesiz, "TAŞ / KOY" yazılı 4 yuva).
 */
export const COLS = FIGS.length + 2; // 10 figür + sağda iki "TAŞ KOY" sütunu
const HOME_SLOTS: Record<string, number[]> = Object.fromEntries(FIGS.map((f, c) => [f, [c, COLS + c]]));
const DROP = ["cfDropTop", "cfDropBottom"] as [string, string];
export const CIFTE_HOME: Home = {
  ghosts: Array.from({ length: COLS * 2 }, (_, i) => FIGS[i % COLS] ?? null),
  slotsFor: (fig) => HOME_SLOTS[fig] ?? [],
  // En sağdaki iki sütun: yeni başlayanlar için "TAŞ / KOY" alanı (buraya bırakılan taş kendi yuvasına dizilir)
  markLines: { [COLS - 2]: DROP, [COLS - 1]: DROP, [COLS * 2 - 2]: DROP, [COLS * 2 - 1]: DROP },
};

type S = Variant["newGame"] extends (...a: never[]) => infer R ? R : never;

export const CIFTE: Variant = {
  id: "cifte", saveKey: "wordokey.cifte", stakeKey: "wordokey.cifteStake", introKey: "wordokey.cifteIntroHide", version: VERSION,
  Icon: UzayIcon,
  cols: COLS,
  seats: 2,
  keys: { title: "ciftetelliButton", introTitle: "cfIntroTitle", introText: "cfIntroText", progress: "cfProgress", hintFirst: "uzHintFirst", forfeited: "cfForfeited", win: "cfWin", lost: "cfLost" },
  newGame: (n, b, seed) => newCifte(n, b, seed) as unknown as S,
  botStep: (s) => botStep(s as unknown as CfState) as unknown as S,
  autoStep: (s) => autoStep(s as unknown as CfState) as unknown as S,
  discard: (s, id) => discardCifte(s as unknown as CfState, id) as unknown as S,
  draw: (s) => drawCifte(s as unknown as CfState) as unknown as S,
  take: (s) => takeCifte(s as unknown as CfState) as unknown as S,
  // İşe yarar: yıldız joker ya da ıstakada ikiden az olan bir figür (elde BOŞ taş olsa da: BOŞ atılır, bu taş kalır)
  // Tek taş uyarısı: çiftin ya da yarım çiftin taşı ve YILDIZ atılmadan önce sorulur (fazlası ve BOŞ taş sorulmaz)
  risky: (rack, tile) => tile.fig === "jstar" || (tile.fig !== "blank" && rack.filter((x) => x.fig === tile.fig).length <= 2),
  helps: (rack, tile) => tile.fig === "jstar" || (tile.fig !== "blank" && rack.filter((x) => x.fig === tile.fig).length < 2),
  progress: (rack) => pairCount(rack as CfTile[]),
  target: TARGET,
  sortRack: (rack) => sortRack(rack as CfTile[]),
  highlighted: (rack) => highlighted(rack as CfTile[]),
  Tile: SymTile,
  home: CIFTE_HOME,
};

export function Cifte(p: Omit<Parameters<typeof MatchGame>[0], "variant">) {
  return <MatchGame variant={CIFTE} {...p} />;
}
