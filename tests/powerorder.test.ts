import { describe, expect, it } from "vitest";
import { orderPower, type PowerCard } from "../src/ui/powerCards";

const mk = (id: string): PowerCard => ({ id, title: id, img: `power/${id}.jpg`, date: "2026-12-01" });
const no = (l: PowerCard[], id: string) => l.length - l.findIndex((c) => c.id === id);

describe("Kelimelerin Gücü kart sırası", () => {
  it("UZAY 13'LÜSÜ kart eklense de silinse de hep 74 numarada, O FM en üstte", () => {
    for (const total of [80, 86, 100]) {
      const l = [mk("o-fm"), ...Array.from({ length: total - 2 }, (_, i) => mk(`k${i}`)), mk("uzay-10lusu")];
      const o = orderPower(l);
      expect(o).toHaveLength(total);
      expect(no(o, "uzay-10lusu")).toBe(74);
      expect(o[0].id).toBe("o-fm");
    }
  });
  it("kart sayısı 74'ten azsa en alta yakın kalır", () => {
    const o = orderPower([mk("o-fm"), mk("a"), mk("uzay-10lusu"), mk("b")]);
    expect(o[0].id).toBe("o-fm");
    expect(o).toHaveLength(4);
  });
});
