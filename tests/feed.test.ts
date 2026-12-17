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
    expect(favoriteGame()).toBe("okey");
    for (let i = 0; i < 3; i++) recordMatch(`uzay:${i}`, true, 10);
    expect(favoriteGame()).toBe("uzay");
    for (let i = 0; i < 4; i++) recordMatch(`cifte:${i}`, false);
    expect(favoriteGame()).toBe("cifte");
  });
});

describe("paylaşım zamanı", () => {
  const now = new Date(2026, 11, 17, 12, 0).getTime();
  const min = 60_000, hour = 60 * min, day = 24 * hour;
  it("şimdi, dakika, saat, gün; bir haftadan eskiyse tarih, başka yıldansa yıl", async () => {
    const { timeLabel, fullTime } = await import("../src/feed");
    expect(timeLabel(now - 20_000, now, "tr-TR")).toBe("şimdi");
    expect(timeLabel(now - 5 * min, now, "tr-TR")).toBe("5 dk önce");
    expect(timeLabel(now - 3 * hour, now, "tr-TR")).toBe("3 sa önce");
    expect(timeLabel(now - 2 * day, now, "tr-TR")).toBe("2 gün önce");
    expect(timeLabel(new Date(2026, 11, 10, 9, 0).getTime(), now, "tr-TR")).toBe("10 Aralık");
    expect(timeLabel(new Date(2024, 10, 20, 9, 0).getTime(), now, "tr-TR")).toBe("20 Kasım 2024");
    expect(fullTime(new Date(2026, 11, 17, 12, 1).getTime(), "tr-TR")).toBe("17 Aralık 2026 12:01");
  });
});
