import { describe, expect, it } from "vitest";
import { allMelds, bestMelds, botStep, canFinishOkey, meldInfo, meldPoints, newGame, type Tile } from "../src/okey/engine";

const ok = { c: 0, n: 5 }; // okey: sarı 5
let id = 1000;
const T = (c: number, n: number): Tile => ({ id: id++, c, n });
const W = (): Tile => ({ id: id++, c: 0, n: 5 });

describe("rakamlı okey", () => {
  it("deste 106 taş; dağıtım 15/14/14/14 (okey), 22/21/21/21 (101)", () => {
    const g = newGame("okey", ["a", "b", "c", "d"], 5);
    const counts = g.players.map((p) => p.hand.length).sort();
    expect(counts).toEqual([14, 14, 14, 15]);
    expect(g.deck.length + 15 + 42 + 1).toBe(106);
    const h = newGame("101", ["a", "b", "c", "d"], 5);
    expect(h.players.map((p) => p.hand.length).sort()).toEqual([21, 21, 21, 22]);
    expect(g.okey.n).toBe(g.indicator.n === 13 ? 1 : g.indicator.n + 1);
  });
  it("per kuralları: seri, 12-13-1, 13-1-2 olmaz, aynı sayı farklı renk", () => {
    expect(meldInfo([T(1, 3), T(1, 4), T(1, 5)], ok)?.kind).toBe("run");
    expect(meldInfo([T(1, 12), T(1, 13), T(1, 1)], ok)?.kind).toBe("run");
    expect(meldInfo([T(1, 13), T(1, 1), T(1, 2)], ok)).toBeNull();
    expect(meldInfo([T(1, 7), T(2, 7), T(3, 7)], ok)?.kind).toBe("set");
    expect(meldInfo([T(1, 7), T(1, 7), T(3, 7)], ok)).toBeNull();
    expect(meldInfo([T(1, 3), W(), T(1, 5)], ok)?.kind).toBe("run");
    expect(meldPoints([T(1, 3), W(), T(1, 5)], ok)).toBe(12);
  });
  it("14 taş perlere bölünür (okeyle) ve 7 çift biter", () => {
    const hand = [T(1, 1), T(1, 2), T(1, 3), T(2, 7), T(3, 7), T(1, 7), T(3, 10), T(3, 11), W(), T(3, 13), T(2, 4), T(2, 5), T(2, 6), T(2, 8)];
    // 2,4-5-6-(7 kullanıldı) ... son taş 8 boşta: bitmez
    expect(canFinishOkey(hand, ok)).toBe(false);
    hand[13] = T(2, 3); // 3-4-5-6
    expect(canFinishOkey(hand, ok)).toBe(true);
    expect(allMelds(hand, ok)).not.toBeNull();
    const pairs = [1, 2, 3, 4, 6, 7].flatMap((n) => [T(3, n), T(3, n)]);
    expect(canFinishOkey([...pairs, T(2, 9), W()], ok)).toBe(true);
  });
  it("101: en yüksek per toplamı", () => {
    const hand = [T(1, 11), T(1, 12), T(1, 13), T(2, 10), T(3, 10), T(0, 10), T(2, 9), T(2, 8), T(2, 7), T(0, 1)];
    const b = bestMelds(hand, ok);
    expect(b.points).toBe(36 + 30 + 24);
  });
  it("bilgisayarlar oyunu sonuna kadar oynar (okey ve 101)", () => {
    for (const mode of ["okey", "101"] as const) for (const seed of [1, 2, 3]) {
      let g = newGame(mode, ["a", "b", "c", "d"], seed);
      g.players.forEach((p) => (p.bot = true));
      let k = 0;
      const t0 = Date.now();
      while (g.phase === "play" && k++ < 2000) g = botStep(g);
      expect(g.phase).toBe("over");
      expect(Date.now() - t0).toBeLessThan(20000);
      const total = g.players.reduce((a, p) => a + p.hand.length + p.discards.length, 0) + g.deck.length + g.melds.reduce((a, m) => a + m.tiles.length, 0) + 1;
      expect(total).toBe(106);
    }
  });
});
