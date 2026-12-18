import { describe, expect, it } from "vitest";
import { BOT_MIN_TURNS } from "../src/match/engine";
import { COUNT, HAND, SETS, SYMBOLS, SYM_NAME, symName, botStep, createSet, discardUzay, distinctCount, isComplete, newUzay, type UState, type UTile } from "../src/uzay/engine";

const tiles = (syms: (typeof SYMBOLS)[number][]): UTile[] => syms.map((fig, id) => ({ id, fig }));

describe("Uzay", () => {
  it("100 taş: 14 figürden 7'şer ve 2 joker (yıldırım); herkese 14; ilk başlayan önce taş çeker", () => {
    const set = createSet();
    expect(set.length).toBe(100);
    expect(SYMBOLS.length).toBe(15);
    for (const f of SETS) expect(set.filter((t) => t.fig === f).length).toBe(7);
    expect(set.filter((t) => t.fig === "bulb").length).toBe(2);
    expect(Object.values(COUNT).reduce((a, b) => a + b, 0)).toBe(100);
    const g = newUzay(["a", "b", "c", "d"], [false, true, true, true], 42);
    expect(g.players.map((p) => p.rack.length)).toEqual([14, 14, 14, 14]);
    expect(g.phase).toBe("draw");
    expect(g.deck.length).toBe(100 - 56);
  });

  it("dağıtılan elde en çok 8 farklı taş (her joker ayrı sayılır); deste ve el sayıları doğru, taş kaybolmaz", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const g = newUzay(["a", "b", "c", "d"], [true, true, true, true], seed);
      for (const p of g.players) expect(new Set(p.rack.map((t) => (t.fig === "bulb" ? `j${t.id}` : t.fig))).size).toBeLessThanOrEqual(8);
      expect(g.deck.length + 56).toBe(100);
      expect(new Set([...g.deck, ...g.players.flatMap((p) => p.rack)].map((t) => t.id)).size).toBe(100);
    }
  });

  it("adlar: gezegenler İngilizce; Türkçede GÜNEŞ, AY, YILDIZ, ASTRONOT, UZAYLI, MEKİK", () => {
    expect(SYM_NAME.world).toBe("WORLD");
    expect(SYM_NAME.alien).toBe("ALIEN");
    expect(SYM_NAME.shuttle).toBe("SHUTTLE");
    expect(symName("sun", "tr")).toBe("GÜNEŞ");
    expect(symName("moon", "tr")).toBe("AY");
    expect(symName("star", "tr")).toBe("YILDIZ");
    expect(symName("astronaut", "tr")).toBe("ASTRONOT");
    expect(symName("alien", "tr")).toBe("UZAYLI");
    expect(symName("shuttle", "tr")).toBe("MEKİK");
    expect(symName("world", "tr")).toBe("WORLD");
    expect(symName("alien", "en")).toBe("ALIEN");
    expect(symName("bulb", "tr")).toBe("YILDIRIM");
    expect(SYM_NAME.bulb).toBe("LIGHTNING");
  });

  it("per sayısı 14; yıldırım joker olarak eksik figürün yerine geçer; Astronot joker değil", () => {
    expect(SETS.length).toBe(14);
    expect(HAND).toBe(14);
    expect(isComplete(tiles([...SETS]))).toBe(true);
    const dup = [...SETS.slice(0, 13), "astronaut"] as (typeof SYMBOLS)[number][];
    expect(isComplete(tiles(dup))).toBe(false);
    expect(distinctCount(tiles(dup))).toBe(13);
    expect(isComplete(tiles([...SETS.slice(0, 13), "bulb"]))).toBe(true);
    expect(isComplete(tiles([...SETS.slice(0, 12), "bulb", "bulb"]))).toBe(true);
    expect(distinctCount(tiles([...SETS.slice(0, 12), "bulb", "mars"]))).toBe(13);
  });

  it("taş atınca 14 per tamamsa oyun biter, atan kazanır; bilgisayar fazla taşı atar", () => {
    const g = newUzay(["a", "b", "c", "d"], [false, true, true, true], 7);
    g.players[g.current].rack = tiles([...SETS, "mars"]).map((t) => ({ ...t, id: 1000 + t.id }));
    g.phase = "discard"; // taş çekmiş, 15 taşla atma sırasında
    g.turns = BOT_MIN_TURNS;
    const s = botStep(g, () => 0.5);
    expect(s.phase).toBe("over");
    expect(s.winner).toBe(g.current);
    expect(isComplete(s.players[g.current].rack)).toBe(true);
    const g2 = newUzay(["a", "b", "c", "d"], [false, true, true, true], 8);
    g2.players[g2.current].rack = tiles([...SETS.slice(0, 13), "bulb", "mars"]).map((t) => ({ ...t, id: 2000 + t.id }));
    g2.phase = "discard";
    g2.turns = BOT_MIN_TURNS;
    const s3 = botStep(g2, () => 0.5);
    expect(s3.phase).toBe("over");
    expect(s3.players[g2.current].rack.some((t) => t.fig === "bulb")).toBe(true);
    const extra = g.players[g.current].rack[HAND].id;
    const s2 = discardUzay(g, extra);
    expect(s2.phase).toBe("over");
  });

  it("bilgisayarlar kendi kendine oyunu bitirir (kazanan ya da berabere); taş sayısı korunur", () => {
    for (let seed = 1; seed <= 20; seed++) {
      let g: UState = newUzay(["a", "b", "c", "d"], [true, true, true, true], seed);
      for (let k = 0; k < 8000 && g.phase !== "over"; k++) g = botStep(g, () => 0.5);
      expect(g.phase).toBe("over");
      const total = g.deck.length + g.players.reduce((a, p) => a + p.rack.length, 0) + g.discards.reduce((a, d) => a + d.length, 0);
      expect(total).toBe(100);
      if (g.winner !== null && g.winner !== undefined) expect(isComplete(g.players[g.winner].rack)).toBe(true);
      // Bilgisayar ilk 4 tur dolmadan bitiremez
      if (g.winner !== null && g.winner !== undefined) expect(g.turns).toBeGreaterThanOrEqual(BOT_MIN_TURNS);
    }
  });
});
