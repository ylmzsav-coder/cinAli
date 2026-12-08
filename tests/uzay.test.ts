import { describe, expect, it } from "vitest";
import { COUNT, HAND, SYMBOLS, SYM_NAME, botStep, createSet, discardUzay, distinctCount, isComplete, newUzay, type UState, type UTile } from "../src/uzay/engine";

const tiles = (syms: (typeof SYMBOLS)[number][]): UTile[] => syms.map((fig, id) => ({ id, fig }));

describe("Uzay", () => {
  it("106 taş: 8 gezegenden 10'ar, Güneş/Ay/Yıldız 8'er, 2 Astronot; herkese 12, başlayana 13", () => {
    const set = createSet();
    expect(set.length).toBe(106);
    expect(SYMBOLS.length).toBe(12);
    expect(set.filter((t) => t.fig === "world").length).toBe(10);
    expect(set.filter((t) => t.fig === "sun").length).toBe(8);
    expect(set.filter((t) => t.fig === "astronaut").length).toBe(2);
    expect(Object.values(COUNT).reduce((a, b) => a + b, 0)).toBe(106);
    const g = newUzay(["a", "b", "c", "d"], [false, true, true, true], 42);
    const sizes = g.players.map((p) => p.rack.length).sort();
    expect(sizes).toEqual([12, 12, 12, 13]);
    expect(g.deck.length).toBe(106 - 49);
  });

  it("adlar 7 dilde İngilizce; Dünya WORLD", () => {
    expect(SYM_NAME.world).toBe("WORLD");
    expect(Object.values(SYM_NAME)).toContain("ASTRONAUT");
  });

  it("12 farklı taş kazanır; tekrar eden taş varsa kazanmaz", () => {
    expect(isComplete(tiles([...SYMBOLS]))).toBe(true);
    const dup = [...SYMBOLS.slice(0, 11), "mars"] as (typeof SYMBOLS)[number][];
    expect(isComplete(tiles(dup))).toBe(false);
    expect(distinctCount(tiles(dup))).toBe(11);
  });

  it("taş atınca 12 farklı taş kalırsa oyun biter, atan kazanır", () => {
    const g = newUzay(["a", "b", "c", "d"], [false, true, true, true], 7);
    g.players[g.current].rack = tiles([...SYMBOLS, "mars"]).map((t) => ({ ...t, id: 1000 + t.id }));
    const extra = g.players[g.current].rack[HAND].id;
    const s = discardUzay(g, extra);
    expect(s.phase).toBe("over");
    expect(s.winner).toBe(g.current);
  });

  it("bilgisayarlar kendi kendine oyunu bitirir (kazanan ya da berabere); taş sayısı korunur", () => {
    for (let seed = 1; seed <= 20; seed++) {
      let g: UState = newUzay(["a", "b", "c", "d"], [true, true, true, true], seed);
      for (let k = 0; k < 3000 && g.phase !== "over"; k++) g = botStep(g, () => 0.5);
      expect(g.phase).toBe("over");
      const total = g.deck.length + g.players.reduce((a, p) => a + p.rack.length, 0) + g.discards.reduce((a, d) => a + d.length, 0);
      expect(total).toBe(106);
      if (g.winner !== null && g.winner !== undefined) expect(isComplete(g.players[g.winner].rack)).toBe(true);
    }
  });
});
