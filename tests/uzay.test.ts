import { describe, expect, it } from "vitest";
import { BOT_MIN_TURNS } from "../src/match/engine";
import { COUNT, HAND, SETS, SYMBOLS, SYM_NAME, symName, botStep, createSet, discardUzay, distinctCount, isComplete, newUzay, type UState, type UTile } from "../src/uzay/engine";

const tiles = (syms: (typeof SYMBOLS)[number][]): UTile[] => syms.map((fig, id) => ({ id, fig }));

describe("Uzay", () => {
  it("88 taş: 11 sembolden 8'er, joker (Astronot) yok; herkese 11; ilk başlayan önce taş çeker", () => {
    const set = createSet();
    expect(set.length).toBe(88);
    expect(SYMBOLS.length).toBe(12);
    expect(set.filter((t) => t.fig === "world").length).toBe(8);
    expect(set.filter((t) => t.fig === "sun").length).toBe(8);
    expect(set.filter((t) => t.fig === "astronaut").length).toBe(0);
    expect(Object.values(COUNT).reduce((a, b) => a + b, 0)).toBe(88);
    const g = newUzay(["a", "b", "c", "d"], [false, true, true, true], 42);
    const sizes = g.players.map((p) => p.rack.length).sort();
    expect(sizes).toEqual([11, 11, 11, 11]);
    expect(g.phase).toBe("draw");
    expect(g.deck.length).toBe(88 - 44);
  });

  it("dağıtılan elde en çok 5 farklı taş (Astronot ayrı sayılır); deste ve el sayıları doğru", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const g = newUzay(["a", "b", "c", "d"], [true, true, true, true], seed);
      for (const p of g.players) {
        const kinds = new Set(p.rack.map((t) => (t.fig === "astronaut" ? `j${t.id}` : t.fig)));
        expect(kinds.size).toBeLessThanOrEqual(5);
      }
      expect(g.players.reduce((n, p) => n + p.rack.length, 0)).toBe(44);
      expect(g.deck.length + 44).toBe(88);
      expect(new Set([...g.deck, ...g.players.flatMap((p) => p.rack)].map((t) => t.id)).size).toBe(88);
    }
  });

  it("adlar 7 dilde İngilizce; Dünya WORLD", () => {
    expect(SYM_NAME.world).toBe("WORLD");
    expect(Object.values(SYM_NAME)).toContain("ASTRONAUT");
    expect(symName("sun", "tr")).toBe("GÜNEŞ");
    expect(symName("moon", "tr")).toBe("AY");
    expect(symName("star", "tr")).toBe("YILDIZ");
    expect(symName("astronaut", "tr")).toBe("ASTRONOT");
    expect(symName("world", "tr")).toBe("WORLD");
    expect(symName("sun", "en")).toBe("SUN");
  });

  it("per sayısı 11; eski kayıtlı oyunlarda Astronot joker olarak eksik taşın yerine geçer", () => {
    expect(SETS.length).toBe(11);
    expect(HAND).toBe(11);
    expect(isComplete(tiles([...SETS]))).toBe(true);
    expect(isComplete(tiles([...SETS.slice(0, 10), "astronaut"]))).toBe(true);
    expect(isComplete(tiles([...SETS.slice(0, 9), "astronaut", "astronaut"]))).toBe(true);
    const dup = [...SETS.slice(0, 10), "mars"] as (typeof SYMBOLS)[number][];
    expect(isComplete(tiles(dup))).toBe(false);
    expect(distinctCount(tiles(dup))).toBe(10);
    expect(distinctCount(tiles([...SETS.slice(0, 9), "astronaut", "mars"]))).toBe(10);
  });

  it("taş atınca 11 per tamamsa oyun biter, atan kazanır; bilgisayar Astronot atmaz", () => {
    const g = newUzay(["a", "b", "c", "d"], [false, true, true, true], 7);
    g.players[g.current].rack = tiles([...SETS.slice(0, 10), "astronaut", "mars"]).map((t) => ({ ...t, id: 1000 + t.id }));
    g.turns = BOT_MIN_TURNS;
    g.phase = "discard"; // taş çekmiş, 12 taşla atma sırasında
    g.turns = BOT_MIN_TURNS;
    const s = botStep(g, () => 0.5);
    expect(s.phase).toBe("over");
    expect(s.winner).toBe(g.current);
    expect(s.players[g.current].rack.some((t) => t.fig === "astronaut")).toBe(true);
    const extra = g.players[g.current].rack[HAND].id;
    const s2 = discardUzay(g, extra);
    expect(s2.phase).toBe("over");
  });

  it("bilgisayarlar kendi kendine oyunu bitirir (kazanan ya da berabere); taş sayısı korunur", () => {
    for (let seed = 1; seed <= 20; seed++) {
      let g: UState = newUzay(["a", "b", "c", "d"], [true, true, true, true], seed);
      for (let k = 0; k < 3000 && g.phase !== "over"; k++) g = botStep(g, () => 0.5);
      expect(g.phase).toBe("over");
      const total = g.deck.length + g.players.reduce((a, p) => a + p.rack.length, 0) + g.discards.reduce((a, d) => a + d.length, 0);
      expect(total).toBe(88);
      if (g.winner !== null && g.winner !== undefined) expect(isComplete(g.players[g.winner].rack)).toBe(true);
      // Bilgisayar ilk 4 tur dolmadan bitiremez
      if (g.winner !== null && g.winner !== undefined) expect(g.turns).toBeGreaterThanOrEqual(BOT_MIN_TURNS);
    }
  });
});
