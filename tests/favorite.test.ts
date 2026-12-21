import { describe, expect, it } from "vitest";
import { pickFavorite, rateListAllowed } from "../src/favorite";

const c = (o: Partial<{ tables: number; w101: number; uzay: number; cifte: number; pisti: number }>) => ({ tables: 0, w101: 0, uzay: 0, cifte: 0, pisti: 0, ...o });

describe("en çok oynanan oyun ve başarı oranı listesi (Pişti kuralı)", () => {
  it("hiç oyun yoksa yok; listeye engel yok", () => {
    expect(pickFavorite(c({}))).toBe(null);
    expect(rateListAllowed(c({}))).toBe(true);
  });
  it("Word Okey sayısı toplamdan Uzay, Çiftetelli ve Pişti düşülerek bulunur", () => {
    expect(pickFavorite(c({ tables: 200, pisti: 60, uzay: 10 }))).toBe("okey");
    expect(rateListAllowed(c({ tables: 200, pisti: 60, uzay: 10 }))).toBe(true);
  });
  it("en çok Pişti oynayan başarı oranı listesine giremez", () => {
    expect(pickFavorite(c({ tables: 200, pisti: 150 }))).toBe("pisti");
    expect(rateListAllowed(c({ tables: 200, pisti: 150 }))).toBe(false);
  });
  it("en çok Tavla oynayan başarı oranı listesine girebilir", () => {
    expect(pickFavorite(c({ tables: 200, tavla: 150 }))).toBe("tavla");
    expect(rateListAllowed(c({ tables: 200, tavla: 150 }))).toBe(true);
  });
  it("eşitlikte Pişti seçilmez (listeye girer)", () => {
    expect(pickFavorite(c({ tables: 100, pisti: 50 }))).toBe("okey");
    expect(rateListAllowed(c({ tables: 100, pisti: 50 }))).toBe(true);
    expect(pickFavorite(c({ tables: 40, w101: 20, pisti: 20 }))).toBe("okey");
  });
});
