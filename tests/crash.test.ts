import { beforeEach, describe, expect, it, vi } from "vitest";

// Hata bildirimi: gürültü süzgeci ve cihazdaki bekleme kuyruğu (sunucu kapalıyken)
const store = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
vi.stubGlobal("navigator", { onLine: false });
vi.stubGlobal("__APP_VERSION__", "test");

describe("hata bildirimi", async () => {
  const { isNoise, reportError, pendingCrashes } = await import("../src/crash");
  beforeEach(() => store.clear());
  it("oyunla ilgisiz gürültüyü ayıklar", () => {
    expect(isNoise("ResizeObserver loop completed with undelivered notifications.")).toBe(true);
    expect(isNoise("Script error.")).toBe(true);
    expect(isNoise("x", "at foo (chrome-extension://abc/x.js:1:1)")).toBe(true);
    expect(isNoise("TypeError: Cannot read properties of undefined (reading 'id')")).toBe(false);
  });
  it("sunucu kapalıyken raporu cihazda bekletir, aynı hatayı bir kez yazar, en çok 8", () => {
    const e = new TypeError("bozuk taş");
    reportError(e, "render"); reportError(e, "render");
    const q = pendingCrashes();
    expect(q.length).toBe(1);
    expect(q[0].message).toBe("TypeError: bozuk taş");
    expect(q[0].where).toBe("render");
    for (let i = 0; i < 20; i++) reportError(new Error(`hata ${i}`));
    expect(pendingCrashes().length).toBe(8);
  });
});
