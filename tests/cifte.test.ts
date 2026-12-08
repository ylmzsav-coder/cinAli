import { describe, expect, it } from "vitest";
import { createSet, newCifte, isComplete, pairCount, botStep, discardChoice, helps, HAND, TARGET, FIGS, COPIES, type CfTile } from "../src/cifte/engine";

const T = (id: number, fig: string) => ({ id, fig }) as CfTile;
const full = () => FIGS.flatMap((f, i) => [T(i * 2, f), T(i * 2 + 1, f)]);

describe("Çiftetelli", () => {
  it("11 figür × 14 taş + 2 ampul = 156 taş", () => {
    const s = createSet();
    expect(FIGS.length).toBe(11);
    expect(COPIES).toBe(14);
    expect(s.length).toBe(156);
    expect(s.filter((x) => x.fig === "bulb").length).toBe(2);
    for (const f of FIGS) expect(s.filter((x) => x.fig === f).length).toBe(14);
  });
  it("herkese 22 taş, ilk başlayan önce çeker, elde en çok 9 farklı figür", () => {
    for (let seed = 1; seed < 40; seed++) {
      const g = newCifte(["a", "b", "c", "d"], [false, true, true, true], seed);
      expect(g.phase).toBe("draw");
      expect(g.deck.length).toBe(156 - 88);
      for (const p of g.players) {
        expect(p.rack.length).toBe(HAND);
        expect(new Set(p.rack.filter((x) => x.fig !== "bulb").map((x) => x.fig)).size).toBeLessThanOrEqual(9);
      }
    }
  });
  it("11 çift tamam; joker eksik taşın yerine geçer", () => {
    expect(TARGET).toBe(11);
    expect(isComplete(full())).toBe(true);
    const r = full(); r[0] = T(99, "bulb");
    expect(isComplete(r)).toBe(true);
    const r2 = full(); r2[0] = T(99, "sun"); // MERCURY tek, GÜNEŞ üç
    expect(isComplete(r2)).toBe(false);
    expect(pairCount(r2)).toBe(10);
  });
  it("bilgisayar fazlalığı atar, ampulü tutar; işine yarayan taşı tanır", () => {
    const g = newCifte(["a", "b", "c", "d"], [true, true, true, true], 7);
    const rack = [...full().slice(2), T(90, "sun"), T(91, "bulb"), T(92, "mercury")];
    g.players[g.current].rack = rack;
    g.phase = "discard";
    expect([90, 92].concat(rack.filter((x) => x.fig === "sun").map((x) => x.id))).toContain(discardChoice(g, g.current, () => 0));
    expect(helps(rack, T(93, "mercury"))).toBe(true);
    expect(helps(rack, T(94, "venus"))).toBe(false);
  });
  it("oyunlar biter, taş sayısı korunur", () => {
    for (let seed = 1; seed < 30; seed++) {
      let s = newCifte(["a", "b", "c", "d"], [true, true, true, true], seed);
      for (let k = 0; k < 3000 && s.phase !== "over"; k++) s = botStep(s);
      expect(s.phase).toBe("over");
      const n = s.deck.length + s.players.reduce((a, p) => a + p.rack.length, 0) + s.discards.reduce((a, d) => a + d.length, 0);
      expect(n).toBe(156);
    }
  });
});
