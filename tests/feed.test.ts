import { beforeEach, describe, expect, it } from "vitest";

const store = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
} as Storage;

const { recordMatch } = await import("../src/stats");
const { favoriteGame } = await import("../src/feed");

describe("Akış: en çok oynanan oyun", () => {
  beforeEach(() => store.clear());
  it("hiç oyun yoksa boş", () => expect(favoriteGame()).toBeNull());
  it("Uzay ve Çiftetelli ayrı sayılır, Word Okey'den düşülür", () => {
    store.set("wordokey.stats", JSON.stringify({ gamesPlayed: 2, gamesWon: 1, gamesLost: 1 }));
    expect(favoriteGame()).toBe("Word Okey");
    for (let i = 0; i < 3; i++) recordMatch(`uzay:${i}`, true, 10);
    expect(favoriteGame()).toBe("Uzay");
    for (let i = 0; i < 4; i++) recordMatch(`cifte:${i}`, false);
    expect(favoriteGame()).toBe("Çiftetelli");
  });
});
