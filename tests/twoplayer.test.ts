import { describe, expect, it } from "vitest";
import { newUzay, botStep as uzayStep } from "../src/uzay/engine";
import { newCifte, botStep as cifteStep } from "../src/cifte/engine";
import { nextOf, prevOf } from "../src/match/engine";

// Arkadaşla oyna: Uzay ve Çiftetelli 2 kişilik özel odada da oynanır.
describe("2 kişilik özel oda", () => {
  it("sıra iki oyuncu arasında döner", () => {
    expect(nextOf(0, 2)).toBe(1);
    expect(nextOf(1, 2)).toBe(0);
    expect(prevOf(0, 2)).toBe(1);
    expect(prevOf(0)).toBe(3);
  });
  for (const [name, make, step] of [["Uzay", newUzay, uzayStep], ["Çiftetelli", newCifte, cifteStep]] as const) {
    it(`${name}: 2 kişilik oyun dağıtılır ve biter`, () => {
      let won = 0;
      for (let g = 0; g < 100; g++) {
        let s = make(["A", "B"], [true, true], g + 1);
        expect(s.players).toHaveLength(2);
        expect(s.discards).toHaveLength(2);
        expect(s.current).toBeLessThan(2);
        for (let k = 0; k < 20000 && s.phase !== "over"; k++) {
          s = (step as (x: typeof s) => typeof s)(s);
          expect(s.current).toBeLessThan(2);
        }
        expect(s.phase).toBe("over");
        if (s.winner != null) won++;
      }
      expect(won).toBeGreaterThan(80);
    });
  }
});
