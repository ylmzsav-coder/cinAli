/**
 * İzle Kazan (ödüllü reklam, cihaz kumbarası): her reklam +50 çip, günde en çok 5; ertesi gün sıfırlanır
 * (kullanıcının isteği, 24.12.2026). Sunucu sürümü tests/emulator/wallet.mjs'te.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  };
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-24T10:00:00Z"));
  vi.resetModules();
});
afterEach(() => vi.useRealTimers());

const load = async () => import("../src/economy/wallet");

describe("İzle Kazan", () => {
  it("ödül 50 çip, günde 5 hak", async () => {
    const { AD_REWARD, AD_DAILY_LIMIT } = await load();
    expect(AD_REWARD).toBe(50);
    expect(AD_DAILY_LIMIT).toBe(5);
  });
  it("her reklam +50; sayaç 5/5'ten 0/5'e iner; 6. reklam reddedilir", async () => {
    store.set("cinali.wallet", JSON.stringify({ balance: 1000 }));
    const { wallet } = await load();
    expect(wallet.adsLeftToday()).toBe(5);
    for (let i = 1; i <= 5; i++) {
      await wallet.rewardAd();
      expect(wallet.snapshot.balance).toBe(1000 + 50 * i);
      expect(wallet.adsLeftToday()).toBe(5 - i);
    }
    await expect(wallet.rewardAd()).rejects.toMatchObject({ code: "adLimit" });
    expect(wallet.snapshot.balance).toBe(1250);
  });
  it("hak sayısı kaydedilir: uygulama yeniden açılınca kalan hak aynı", async () => {
    store.set("cinali.wallet", JSON.stringify({ balance: 1000 }));
    const a = await load();
    await a.wallet.rewardAd();
    await a.wallet.rewardAd();
    vi.resetModules();
    const b = await load();
    expect(b.wallet.adsLeftToday()).toBe(3);
    expect(b.wallet.snapshot.balance).toBe(1100);
  });
  it("ertesi gün haklar yeniden 5", async () => {
    store.set("cinali.wallet", JSON.stringify({ balance: 1000, adsDay: "2026-12-24", adsToday: 5 }));
    const a = await load();
    expect(a.wallet.adsLeftToday()).toBe(0);
    vi.setSystemTime(new Date("2026-12-25T10:00:00Z"));
    expect(a.wallet.adsLeftToday()).toBe(5);
    await a.wallet.rewardAd();
    expect(a.wallet.adsLeftToday()).toBe(4);
    expect(a.wallet.snapshot.balance).toBe(1050);
  });
});
