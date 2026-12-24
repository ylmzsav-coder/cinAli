/**
 * Mağaza (kullanıcının isteği, 24.12.2026): çip paketleri, indirim oranları, satın alınca çip kumbaraya eklenir.
 * Ekran: tests/e2e/run.cjs; sunucu: tests/emulator/wallet.mjs.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CHIP_PACKS, buyPack, packSaving } from "../src/economy/store";

describe("Mağaza paketleri", () => {
  it("6 paket: 1.000 / 5.000 / 15.000 / 30.000 / 50.000 / 100.000 çip", () => {
    expect(CHIP_PACKS.map((p) => p.chips)).toEqual([1000, 5000, 15000, 30000, 50000, 100000]);
    expect(new Set(CHIP_PACKS.map((p) => p.productId)).size).toBe(6);
    for (const p of CHIP_PACKS) expect(p.productId).toBe(`wordokey_cip_${p.chips / 1000}k`);
  });
  it("fiyatlar: 9,90 / 39,90 / 99,90 / 179,90 / 279,90 / 494,90 TL; paket büyüdükçe çip başı fiyat düşer", () => {
    expect(CHIP_PACKS.map((p) => p.priceTry)).toEqual([9.9, 39.9, 99.9, 179.9, 279.9, 494.9]);
    const per = CHIP_PACKS.map((p) => p.priceTry / p.chips);
    for (let i = 1; i < per.length; i++) expect(per[i]).toBeLessThan(per[i - 1]);
  });
  it("indirim oranları (1.000'lik pakete göre): 0 / 19 / 33 / 39 / 43 / 50", () => {
    expect(CHIP_PACKS.map(packSaving)).toEqual([0, 19, 33, 39, 43, 50]);
  });
  it("rozetler: 5.000 en popüler, 100.000 en avantajlı", () => {
    expect(CHIP_PACKS.find((p) => p.badge === "badge_popular")?.chips).toBe(5000);
    expect(CHIP_PACKS.find((p) => p.badge === "badge_best")?.chips).toBe(100000);
  });
});

describe("Satın alma (test mağazası)", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k) };
    vi.resetModules();
  });
  it("satın alınan paketin çipi kumbaraya eklenir", async () => {
    store.set("cinali.wallet", JSON.stringify({ balance: 300 }));
    const { wallet } = await import("../src/economy/wallet");
    const { chips, transactionId } = await buyPack(CHIP_PACKS[1]);
    expect(transactionId).toBeUndefined(); // test mağazası: makbuz yok, çipi cihaz verir
    expect(chips).toBe(5000);
    await wallet.purchase(chips, CHIP_PACKS[1].productId);
    expect(wallet.snapshot.balance).toBe(5300);
    expect(JSON.parse(store.get("cinali.wallet")!).balance).toBe(5300);
  });
});
