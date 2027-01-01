import { describe, expect, it } from "vitest";
import { orderPower, type PowerCard } from "../src/ui/powerCards";

const mk = (id: string): PowerCard => ({ id, title: id, img: `power/${id}.jpg`, date: "2026-12-01" });

describe("Kelimelerin Gücü kart sırası", () => {
  it("O FM, İLLERİN MEŞHURLARI, UZAY 13'lüsü, AUDİ 10'u hep en üstte bu sırayla", () => {
    for (const total of [10, 52, 100]) {
      const l = [...Array.from({ length: total - 4 }, (_, i) => mk(`k${i}`)), mk("araba-kok1"), mk("uzay-10lusu"), mk("o-fm"), mk("iller-meshur")];
      const o = orderPower(l);
      expect(o).toHaveLength(total);
      expect(o.slice(0, 4).map((c) => c.id)).toEqual(["o-fm", "iller-meshur", "uzay-10lusu", "araba-kok1"]);
      expect(o[4].id).toBe("k0");
    }
  });
  it("sabit kartlardan biri silinse de diğerleri sırasını korur", () => {
    const o = orderPower([mk("a"), mk("araba-kok1"), mk("o-fm"), mk("b")]);
    expect(o.map((c) => c.id)).toEqual(["o-fm", "araba-kok1", "a", "b"]);
  });
});
