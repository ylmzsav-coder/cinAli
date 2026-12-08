import { beforeEach, describe, expect, it } from "vitest";

const mem = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
  setItem: (k: string, v: string) => void mem.set(k, String(v)),
  removeItem: (k: string) => void mem.delete(k),
  clear: () => mem.clear(),
};

import { loadStats, myRate, recordMatch } from "../src/stats";

describe("tek çatı başarı oranı", () => {
  beforeEach(() => mem.clear());
  it("Düello, Çifte Telli ve Uzay sonuçları genel orana işlenir; aynı oyun bir kez sayılır", () => {
    recordMatch("cifte:1", true, 400);
    recordMatch("cifte:1", true, 400);
    recordMatch("uzay:2", false);
    recordMatch("duel:3", true);
    const s = loadStats();
    expect(s.gamesPlayed).toBe(3);
    expect(s.gamesWon).toBe(2);
    expect(s.gamesLost).toBe(1);
    expect(s.chipsWon).toBe(400);
    expect(myRate().rate).toBe(67);
  });
});
