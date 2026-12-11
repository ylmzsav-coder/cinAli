import { describe, expect, it } from "vitest";
import { createSet, newCifte, refillDeck, isComplete, pairCount, botStep, discardChoice, helps, drawCifte, HAND, TARGET, FIGS, COPIES, type CfTile } from "../src/cifte/engine";

const T = (id: number, fig: string) => ({ id, fig }) as CfTile;
const full = () => FIGS.flatMap((f, i) => [T(i * 2, f), T(i * 2 + 1, f)]);

describe("Çiftetelli", () => {
  it("11 figür × 10 taş + 2 yıldırım = 112 taş", () => {
    const s = createSet();
    expect(FIGS.length).toBe(11);
    expect(COPIES).toBe(10);
    expect(s.length).toBe(112);
    expect(s.filter((x) => x.fig === "bulb").length).toBe(2);
    for (const f of FIGS) expect(s.filter((x) => x.fig === f).length).toBe(10);
  });
  it("herkese 14 taş, ilk başlayan önce çeker, bir figürden en çok iki", () => {
    for (let seed = 1; seed < 40; seed++) {
      const g = newCifte(["a", "b", "c", "d"], [false, true, true, true], seed);
      expect(g.phase).toBe("draw");
      expect(g.deck.length).toBe(112 - 56);
      g.players.forEach((p, i) => {
        expect(p.rack.length).toBe(14);
        for (const f of FIGS) expect(p.rack.filter((x) => x.fig === f).length).toBeLessThanOrEqual(2);
      });
    }
  });
  it("işe yarayan taş ıstakaya girer, taş atmadan sıra geçer; yaramayan taş için atmak gerekir", () => {
    const g = newCifte(["a", "b", "c", "d"], [true, true, true, true], 3);
    g.phase = "draw";
    const me = g.current;
    g.players[me].rack = [T(500, "mercury")];
    g.deck.push(T(501, "mercury"));
    const n = drawCifte(g);
    expect(n.players[me].rack.length).toBe(2);
    expect(n.current).not.toBe(me);
    expect(n.phase).toBe("draw");
    g.players[me].rack = [T(500, "mercury"), T(502, "mercury")];
    const n2 = drawCifte(g);
    expect(n2.current).toBe(me);
    expect(n2.phase).toBe("discard");
    expect(HAND).toBe(22);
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
  it("bilgisayar fazlalığı atar, yıldırımı tutar; işine yarayan taşı tanır", () => {
    const g = newCifte(["a", "b", "c", "d"], [true, true, true, true], 7);
    const rack = [...full().slice(2), T(90, "sun"), T(91, "bulb"), T(92, "mercury")];
    g.players[g.current].rack = rack;
    g.phase = "discard";
    expect([90, 92].concat(rack.filter((x) => x.fig === "sun").map((x) => x.id))).toContain(discardChoice(g, g.current, () => 0));
    expect(helps(full().filter((x) => x.id !== 0), T(93, "mercury"))).toBe(true);
    expect(helps(full().filter((x) => x.id !== 0), T(94, "venus"))).toBe(false);
  });
  it("oyunlar biter, taş sayısı korunur", () => {
    for (let seed = 1; seed < 30; seed++) {
      let s = newCifte(["a", "b", "c", "d"], [true, true, true, true], seed);
      for (let k = 0; k < 3000 && s.phase !== "over"; k++) s = botStep(s);
      expect(s.phase).toBe("over");
      const n = s.deck.length + s.players.reduce((a, p) => a + p.rack.length, 0) + s.discards.reduce((a, d) => a + d.length, 0);
      expect(n).toBe(112);
    }
  });
  it("deste bitince atılan taşlar karıştırılıp yeni deste olur, yığınların üst taşı kalır", () => {
    const g = newCifte(["a", "b", "c", "d"], [true, true, true, true], 5);
    const tops = [[T(900, "mars"), T(901, "sun")], [T(902, "moon")], [], [T(903, "venus"), T(904, "star"), T(905, "mars")]];
    g.discards = tops;
    g.deck = [];
    refillDeck(g);
    expect(g.deck.map((x) => x.id).sort()).toEqual([900, 903, 904]);
    expect(g.discards.map((d) => d.map((x) => x.id))).toEqual([[901], [902], [], [905]]);
    expect(g.reshuffles).toBe(1);
  });
  it("101 taşla oyunların çoğu biri kazanarak biter (deste bir kez karıştırılır)", () => {
    let won = 0;
    for (let seed = 1; seed <= 200; seed++) {
      let s = newCifte(["a", "b", "c", "d"], [true, true, true, true], seed);
      for (let k = 0; k < 20000 && s.phase !== "over"; k++) s = botStep(s);
      expect(s.phase).toBe("over");
      if (s.winner !== null && s.winner !== undefined) won++;
    }
    expect(won).toBeGreaterThanOrEqual(185);
  });
});
