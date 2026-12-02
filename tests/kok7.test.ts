import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BIRD16_WORDS, BIRD17_WORDS, LAND16_WORDS, LAND17_WORDS, PLANT16_WORDS, PLANT17_WORDS, CITY7_WORDS, CITY8_WORDS, IST7_WORDS, IST8_WORDS, MAH16_WORDS, MAH17_WORDS, COUNTRY7_WORDS, COUNTRY8_WORDS, FRUIT7_WORDS, FRUIT8_WORDS, VEG7_WORDS, VEG8_WORDS, ENERGY_WORDS, FISH_WORDS, SEA_WORDS, LIGHT_WORDS, SPACE_WORDS, wordNumber } from "../src/strokes";

describe("Kelimelerin Kök Değeri", () => {
  it("uzay altılısı: hepsi 16 hareket, kök değeri 7", () => {
    for (const w of SPACE_WORDS) expect([w, wordNumber(w).total, wordNumber(w).root]).toEqual([w, 16, 7]);
  });
  it("ışık 12'lisi: hepsinin kök değeri 7; uzayla birlikte 18 kelime (GÜNEŞ yalnızca uzayda)", () => {
    expect(LIGHT_WORDS.length).toBe(12);
    expect(LIGHT_WORDS).not.toContain("GÜNEŞ");
    expect(SPACE_WORDS.length + LIGHT_WORDS.length).toBe(18);
    for (const w of LIGHT_WORDS) expect([w, wordNumber(w).root]).toEqual([w, 7]);
  });
  it("enerji üçlüsü: ŞİMŞEK, YILDIRIM, ENERJİ hepsi 17 hareket, kök değeri 8", () => {
    expect(ENERGY_WORDS).toEqual(["ŞİMŞEK", "YILDIRIM", "ENERJİ"]);
    for (const w of ENERGY_WORDS) expect([w, wordNumber(w).total, wordNumber(w).root]).toEqual([w, 17, 8]);
  });
  it("deniz 16'lısı hepsi 16 → 7, balık 17'lisi hepsi 17 → 8", () => {
    expect(SEA_WORDS.length).toBe(8);
    for (const w of SEA_WORDS) expect([w, wordNumber(w).total, wordNumber(w).root]).toEqual([w, 16, 7]);
    expect(FISH_WORDS.length).toBe(5);
    for (const w of FISH_WORDS) expect([w, wordNumber(w).total, wordNumber(w).root]).toEqual([w, 17, 8]);
  });
  it("kuş 16'lısı hepsi 16 → 7, kuş 17'lisi hepsi 17 → 8", () => {
    for (const w of BIRD16_WORDS.slice(0, 9)) expect([w, wordNumber(w).total, wordNumber(w).root]).toEqual([w, 16, 7]);
    expect([BIRD16_WORDS[9], wordNumber("ARI").total, wordNumber("ARI").root]).toEqual(["ARI", 7, 7]);
    for (const w of BIRD17_WORDS) expect([w, wordNumber(w).total, wordNumber(w).root]).toEqual([w, 17, 8]);
    expect([BIRD16_WORDS.length, BIRD17_WORDS.length]).toEqual([10, 9]);
    expect(BIRD16_WORDS.slice(-3)).toEqual(["HUDHUD", "PEGASUS", "ARI"]);
    expect(BIRD17_WORDS.slice(-2)).toEqual(["TOYKUŞU", "MELEK"]);
    expect(BIRD16_WORDS).toContain("YARASA");
  });
  it("kara 16'lısı: on ikisi 16, en altta AYI, FİL (7); hepsi kök 7 (YARASA kuşlarda); kara 17'lisi hepsi 17 → 8", () => {
    for (const w of LAND16_WORDS.slice(0, 12)) expect([w, wordNumber(w).total, wordNumber(w).root]).toEqual([w, 16, 7]);
    expect(LAND16_WORDS.slice(12)).toEqual(["AYI", "FİL"]);
    for (const w of LAND16_WORDS.slice(12)) expect([w, wordNumber(w).total, wordNumber(w).root]).toEqual([w, 7, 7]);
    for (const w of LAND17_WORDS) expect([w, wordNumber(w).total, wordNumber(w).root]).toEqual([w, 17, 8]);
    expect([LAND16_WORDS.length, LAND17_WORDS.length]).toEqual([14, 4]);
    expect(LAND17_WORDS).toContain("KARINCA");
    expect(LAND16_WORDS).not.toContain("YARASA");
  });
  it("bitki 16'lısı: dokuzu 16, en altta DUT (7) ve MANDALİNA (25), hepsi kök 7; bitki 17'lisi hepsi 17 → 8", () => {
    for (const w of PLANT16_WORDS.slice(0, 9)) expect([w, wordNumber(w).total, wordNumber(w).root]).toEqual([w, 16, 7]);
    expect(PLANT16_WORDS.slice(9).map((w) => [w, wordNumber(w).total, wordNumber(w).root])).toEqual([["DUT", 7, 7], ["MANDALİNA", 25, 7]]);
    for (const w of PLANT17_WORDS) expect([w, wordNumber(w).total, wordNumber(w).root]).toEqual([w, 17, 8]);
    expect(PLANT17_WORDS).toEqual(expect.arrayContaining(["ZEYTİN", "ÜZÜM"]));
  });
  it("meyve ve sebze 7'lileri hepsi kök 7, 8'lileri hepsi kök 8", () => {
    for (const w of [...FRUIT7_WORDS, ...VEG7_WORDS]) expect([w, wordNumber(w).root]).toEqual([w, 7]);
    for (const w of [...FRUIT8_WORDS, ...VEG8_WORDS]) expect([w, wordNumber(w).root]).toEqual([w, 8]);
    expect([FRUIT7_WORDS.length, VEG7_WORDS.length, FRUIT8_WORDS.length, VEG8_WORDS.length]).toEqual([10, 7, 7, 4]);
  });
  it("ülke 7'lileri: sekizi 16, dördü 7; ülke 8'lileri: sekizi 17, ikisi 8", () => {
    expect(COUNTRY7_WORDS.map((w) => wordNumber(w).total)).toEqual([16, 16, 16, 16, 16, 16, 16, 16, 7, 7, 7, 7]);
    expect(COUNTRY8_WORDS.map((w) => wordNumber(w).total)).toEqual([17, 17, 17, 17, 17, 17, 17, 17, 8, 8]);
  });
  it("il 7'lileri hepsi 16 → 7; il 8'lileri: altısı 17, VAN 8, üçü 26 (kök 8)", () => {
    expect(CITY7_WORDS.map((w) => wordNumber(w).total)).toEqual([16, 16, 16, 16]);
    expect(CITY8_WORDS.map((w) => wordNumber(w).total)).toEqual([17, 17, 17, 17, 17, 17, 8, 26, 26, 26]);
  });
  it("İstanbul 7'lileri (4 × 16, sonra 25, 25, 34) ve 8'lileri (17, 26, 26)", () => {
    expect(IST7_WORDS.map((w) => wordNumber(w).total)).toEqual([16, 16, 16, 16, 25, 25, 34]);
    expect(IST8_WORDS.map((w) => wordNumber(w).total)).toEqual([17, 26, 26]);
  });
  it("İstanbul mahalleleri: 34 tanesi tam 16 → 7, 34 tanesi tam 17 → 8", () => {
    expect([MAH16_WORDS.length, MAH17_WORDS.length]).toEqual([34, 34]);
    for (const w of MAH16_WORDS) expect([w, wordNumber(w).total]).toEqual([w, 16]);
    for (const w of MAH17_WORDS) expect([w, wordNumber(w).total]).toEqual([w, 17]);
  });
  it("Ü 5 hareket: AMPÜL 16 → 7; ELEKTİRİK 25 → 7; küçük harf Türkçe büyütülür", () => {
    expect(wordNumber("AMPÜL").total).toBe(16);
    expect(wordNumber("elektirik")).toMatchObject({ total: 25, root: 7 });
    expect(wordNumber("ışık").letters.join("")).toBe("IŞIK");
  });
  it("kayıtlı yediler listesi sözlükle güncel (npx tsx tools/kok7.ts)", () => {
    const words = readFileSync("public/dict/tr.txt", "utf8").split("\n").map((w) => w.trim()).filter(Boolean);
    const want = words.filter((w) => wordNumber(w).root === 7);
    const [head, ...saved] = readFileSync("public/dict/kok7-tr.txt", "utf8").split("\n").filter(Boolean);
    expect(head).toBe(`# ${words.length}`);
    expect(saved.length).toBe(want.length);
    expect(saved).toEqual(want);
    for (const w of SPACE_WORDS) expect(saved).toContain(w);
  });
});
