import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BIRD16_WORDS, BIRD17_WORDS, LAND16_WORDS, LAND17_WORDS, MAH16_WORDS, MAH17_WORDS, OCEAN16_WORDS, OCEAN17_WORDS, COUNTRY7_WORDS, COUNTRY8_WORDS, ENERGY_WORDS, FISH_WORDS, SEA_WORDS, LIGHT_WORDS, SPACE_EXTRA_WORDS, SPACE_WORDS, digitalRoot, wordNumber } from "../src/strokes";

describe("Kelimelerin Kök Değeri", () => {
  it("kök sayısı 1'den 10'a kadar: 10, 19, 28, 37 → 10 (1'e inmez); 1 → 1, 29 → 11 → 2", () => {
    expect([1, 9, 10, 11, 16, 19, 28, 29, 37, 39].map(digitalRoot)).toEqual([1, 9, 10, 2, 7, 10, 10, 2, 10, 3]);
    expect(wordNumber("SKODA").root).toBe(10);
  });
  it("uzay 19'lusu: kök değeri 7; 16, 25 ya da 34 (ZAMAN TÜNELİ) hareket; UZAY 19'LU kartıyla aynı sıra", () => {
    const LONG = ["ANDROMEDA", "KARA DELİK", "ZAMAN YOLU", "TAKIMYILDIZ", "ÇOBANYILDIZI"];
    for (const w of SPACE_WORDS) expect([w, wordNumber(w).total, wordNumber(w).root]).toEqual([w, w === "ZAMAN TÜNELİ" ? 34 : LONG.includes(w) ? 25 : 16, 7]);
    expect(SPACE_WORDS).toEqual(["ZAMAN", "DÜNYA", "GÜNEŞ", "EVREN", "KAİNAT", "GALAKSİ", "GÖKADA", "PLANET", "GÖKTAŞI", "ASTRONOT", "KUASAR", "KOZMİK", "MEKİK", "ANDROMEDA", "KARA DELİK", "ZAMAN YOLU", "TAKIMYILDIZ", "ÇOBANYILDIZI", "ZAMAN TÜNELİ"]);
  });
  it("KARA DELİK: 3+3+3+3+2+4+2+2+3 = 25, kök değeri 7 (artık uzay listesinin içinde)", () => {
    expect(SPACE_EXTRA_WORDS).toEqual([]);
    const r = wordNumber("KARA DELİK");
    expect([r.parts, r.total, r.root]).toEqual([[3, 3, 3, 3, 2, 4, 2, 2, 3], 25, 7]);
  });
  it("ışık 19'u: hepsinin kök değeri 7; IŞIK 19'U kartıyla aynı sıra (GÜNEŞ uzayda, KOR yok)", () => {
    expect(LIGHT_WORDS.length).toBe(19);
    expect(LIGHT_WORDS).not.toContain("GÜNEŞ");
    expect(LIGHT_WORDS).not.toContain("KOR");
    expect(SPACE_WORDS).toContain("GÜNEŞ");
    for (const w of LIGHT_WORDS) expect([w, wordNumber(w).root]).toEqual([w, 7]);
    // Kelimelerin Gücü'ndeki IŞIK 19'U kartıyla aynı (kullanıcının isteği, 31.12.2026)
    expect(LIGHT_WORDS).toEqual(["IŞIK", "IŞIN", "VOLT", "VAT", "FİŞ", "AMPÜL", "ABAJUR", "AMPER", "ŞALTER", "LİTYUM", "GİGAVAT", "DİRENÇ", "İLETİM", "TRİSTÖR", "ŞOFBEN", "ELEKTİRİK", "TRANSFORMATÖR", "HİDROELEKTRİK", "ELEKTROMANYETİK"]);
  });
  it("enerji 19'u: hepsinin kök değeri 8; ENERJİ 19'U kartıyla aynı sıra", () => {
    expect(ENERGY_WORDS).toEqual(["ŞİMŞEK", "YILDIRIM", "ENERJİ", "FENER", "SANTRAL", "PLAZMA", "HALOJEN", "OSİLATÖR", "TELEVİZYON", "JENERATÖR", "AYDINLATMA", "TOPRAKLAMA", "ELEKTROLİZ", "POWERBANK", "ENDÜKTANS", "LED", "ISITICI", "OHM", "DUY"]);
    for (const w of ENERGY_WORDS) expect([w, wordNumber(w).root]).toEqual([w, 8]);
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
  it("ülke 7'lileri: sekizi 16, dördü 7; ülke 8'lileri: sekizi 17, ikisi 8", () => {
    expect(COUNTRY7_WORDS.map((w) => wordNumber(w).total)).toEqual([16, 16, 16, 16, 16, 16, 16, 16, 7, 7, 7, 7]);
    expect(COUNTRY8_WORDS.map((w) => wordNumber(w).total)).toEqual([17, 17, 17, 17, 17, 17, 17, 17, 8, 8]);
  });
  it("İstanbul mahalleleri: 34 tanesi tam 16 → 7, 34 tanesi tam 17 → 8", () => {
    expect([MAH16_WORDS.length, MAH17_WORDS.length]).toEqual([34, 34]);
    for (const w of MAH16_WORDS) expect([w, wordNumber(w).total]).toEqual([w, 16]);
    for (const w of MAH17_WORDS) expect([w, wordNumber(w).total]).toEqual([w, 17]);
  });
  it("Okyanuslar: PASİFİK, ARKTİK tam 16 → 7; GÜNEY, OKYANUS tam 17 → 8", () => {
    expect(OCEAN16_WORDS.map((w) => wordNumber(w).total)).toEqual([16, 16]);
    expect(OCEAN17_WORDS.map((w) => wordNumber(w).total)).toEqual([17, 17]);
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
    // Sözlükte olmayanlar: özel ad (ANDROMEDA), iki kelimelik (KARA DELİK) ve sözlüğe girmemiş terimler
    const notInDict = ["ANDROMEDA", "KARA DELİK", "ZAMAN YOLU", "ZAMAN TÜNELİ", "GÖKADA", "GÖKTAŞI", "KUASAR", "ÇOBANYILDIZI"];
    for (const w of SPACE_WORDS) if (!notInDict.includes(w)) expect(saved).toContain(w);
  });
  it("kayıtlı sekizler listesi sözlükle güncel; enerji üçlüsü içinde (npx tsx tools/kok7.ts)", () => {
    const words = readFileSync("public/dict/tr.txt", "utf8").split("\n").map((w) => w.trim()).filter(Boolean);
    const want = words.filter((w) => wordNumber(w).root === 8);
    const [head, ...saved] = readFileSync("public/dict/kok8-tr.txt", "utf8").split("\n").filter(Boolean);
    expect(head).toBe(`# ${words.length}`);
    expect(saved).toEqual(want);
    expect(saved.length).toBeGreaterThan(9000);
    for (const w of ["ŞİMŞEK", "YILDIRIM", "ENERJİ"]) expect(saved).toContain(w);
  });
});
