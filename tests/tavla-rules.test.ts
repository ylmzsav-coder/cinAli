/**
 * Tavla kuralları ve masa düzeni (kullanıcının isteği, 24.12.2026): kırık pul, kapalı ev, çift zar, toplama,
 * mars, geri alma, tur sonu; masa 100 → 200, hamle 57 sn.
 */
import { describe, expect, it } from "vitest";
import { TAVLA_STAKES, TAVLA_TURN_SECONDS } from "../src/economy/config";
import { BAR, OFF, endTurn, legalSteps, move, moveTo, newTavla, reach, roll, undoTurn, type TState } from "../src/tavla/engine";

// Boş tahta; oyuncu 0 (pozitif, 23 → 0 yönünde, evi 0–5) sırada. Oyuncu 1 negatif, evi 18–23.
const base = (dice: number[] = []): TState => ({ ...newTavla(["A", "B"], [false, true], 1), points: Array(24).fill(0), bar: [0, 0], off: [0, 0], current: 0, phase: "move", dice, rolled: dice.slice(0, 2), moved: [], opening: undefined });

describe("Tavla: kırık pul", () => {
  it("kırık pul girmeden başka pul oynanamaz", () => {
    const st = base([3, 5]);
    st.bar[0] = 1; st.points[12] = 14; st.points[0] = -15;
    const l = legalSteps(st);
    expect(l.length).toBeGreaterThan(0);
    expect(l.every((m) => m.from === BAR)).toBe(true);
  });
  it("kırık pul rakibin evine zara göre girer (3 → 21. hane)", () => {
    const st = base([3, 5]);
    st.bar[0] = 1; st.points[12] = 14; st.points[0] = -15;
    expect(legalSteps(st).map((m) => m.to).sort()).toEqual([19, 21]);
  });
  it("girerken rakibin tek pulunu kırar", () => {
    const st = base([3, 5]);
    st.bar[0] = 1; st.points[12] = 14; st.points[21] = -1; st.points[0] = -14;
    const n = move(st, BAR, 21);
    expect(n.bar).toEqual([0, 1]);
    expect(n.points[21]).toBe(1);
  });
  it("rakibin evi kapalıysa (6 hane) kırık pul giremez, hamle yok", () => {
    const st = base([6, 5]);
    st.bar[0] = 1; st.points[12] = 14;
    for (let i = 18; i < 24; i++) st.points[i] = -2;
    st.points[0] = -3;
    expect(legalSteps(st)).toEqual([]);
    expect(() => endTurn(st)).not.toThrow();
  });
  it("iki pul kırıksa ikisi de girmeden diğer pullar oynamaz", () => {
    const st = base([2, 4]);
    st.bar[0] = 2; st.points[12] = 13; st.points[0] = -15;
    const n = move(st, BAR, 22);
    expect(legalSteps(n).every((m) => m.from === BAR)).toBe(true);
  });
});

describe("Tavla: çift zar", () => {
  it("çift gelince 4 hamle oynanır", () => {
    let st: TState = { ...base(), phase: "roll", dice: [] };
    st.points[23] = 15; st.points[0] = -15;
    // Çift zar gelen turu bul
    let k = 0;
    for (; k < 200; k++) { const r = roll({ ...st, turns: k + 1 }); if (r.rolled[0] === r.rolled[1]) { st = r; break; } }
    expect(k).toBeLessThan(200);
    expect(st.dice.length).toBe(4);
    let played = 0;
    while (legalSteps(st).length) { const m = legalSteps(st)[0]; st = move(st, m.from, m.to); played++; }
    expect(played).toBe(4);
  });
  it("zar farklıysa 2 hamle", () => {
    let st: TState = { ...base(), phase: "roll", dice: [] };
    st.points[23] = 15; st.points[0] = -15;
    for (let k = 0; k < 200; k++) { const r = roll({ ...st, turns: k + 1 }); if (r.rolled[0] !== r.rolled[1]) { st = r; break; } }
    expect(st.dice.length).toBe(2);
  });
});

describe("Tavla: toplama ve bitiş", () => {
  it("zar tam geliyorsa o haneden toplanır; geride pul varken büyük zarla öndeki toplanmaz", () => {
    const st = base([2, 6]);
    st.points[1] = 1; st.points[4] = 14; st.points[20] = -15;
    const l = legalSteps(st);
    expect(l.some((m) => m.from === 1 && m.to === OFF && m.die === 2)).toBe(true);
    expect(l.some((m) => m.from === 1 && m.to === OFF && m.die === 6)).toBe(false); // 4. hanede pul var
  });
  it("son pulunu toplayan kazanır; rakip hiç pul toplamadıysa mars", () => {
    const st = base([1, 2]);
    st.points[0] = 1; st.off[0] = 14; st.points[20] = -15;
    const n = move(st, 0, OFF);
    expect(n.phase).toBe("over");
    expect(n.winner).toBe(0);
    expect(n.mars).toBe(true);
  });
  it("rakip en az bir pul topladıysa mars değil", () => {
    const st = base([1, 2]);
    st.points[0] = 1; st.off[0] = 14; st.points[20] = -14; st.off[1] = 1;
    const n = move(st, 0, OFF);
    expect(n.winner).toBe(0);
    expect(n.mars).toBe(false);
  });
});

describe("Tavla: tur akışı", () => {
  it("oynanabilecek hamle varken tur bitirilemez", () => {
    const st = base([3, 1]);
    st.points[12] = 15; st.points[0] = -15;
    expect(() => endTurn(st)).toThrow("mustMove");
  });
  it("geri al: bu turdaki hamleler geri alınır", () => {
    let st: TState = { ...base(), phase: "roll", dice: [] };
    st.points[12] = 15; st.points[0] = -15;
    st = roll({ ...st, turns: 3 });
    const before = st.points.slice();
    const m = legalSteps(st)[0];
    const n = undoTurn(move(st, m.from, m.to));
    expect(n.points).toEqual(before);
    expect(n.dice).toEqual(st.dice);
    expect(n.moved).toEqual([]);
  });
  it("tur bitince sıra rakibe geçer, rakip zar atar", () => {
    let st = base([3, 1]);
    st.points[12] = 15; st.points[0] = -15;
    while (legalSteps(st).length) { const m = legalSteps(st)[0]; st = move(st, m.from, m.to); }
    const n = endTurn(st);
    expect(n.current).toBe(1);
    expect(n.phase).toBe("roll");
  });
  it("rakibin iki pulu olan haneye konulmaz, tek pulu kırılır", () => {
    const st = base([3, 4]);
    st.points[12] = 15; st.points[9] = -2; st.points[8] = -1; st.points[0] = -12;
    const l = legalSteps(st);
    expect(l.some((m) => m.to === 9)).toBe(false);
    const hit = l.find((m) => m.to === 8);
    expect(hit?.hit).toBe(true);
  });
});

describe("Tavla: masa", () => {
  it("tek masa: giriş 100, kazanana 200", () => {
    expect(TAVLA_STAKES).toEqual([{ entry: 100, prize: 200 }]);
  });
  it("hamle süresi 57 sn (19 × 3)", () => {
    expect(TAVLA_TURN_SECONDS).toBe(57);
  });
});

describe("Tavla: zarların toplamıyla tek seferde oynama", () => {
  const at = (dice: number[], set: Record<number, number>) => { const st = base(dice); for (const k in set) st.points[k] = set[k]; return st; };
  const keys = (st: TState, from: number) => [...reach(st, from).keys()].sort((a, b) => a - b);
  it("4-3: aynı pul 7 hane gider, iki zar da kullanılır", () => {
    const st = at([4, 3], { 12: 15, 0: -15 });
    expect(keys(st, 12)).toEqual([5, 8, 9]);
    const n = moveTo(st, 12, 5);
    expect([n.points[5], n.dice.length, n.moved.length]).toEqual([1, 0, 2]);
  });
  it("iki ara hane de kapalıysa 7 oynanamaz; biri açıksa oynanır", () => {
    expect(reach(at([4, 3], { 12: 15, 8: -2, 9: -2, 0: -11 }), 12).size).toBe(0);
    expect(keys(at([4, 3], { 12: 15, 8: -2, 0: -13 }), 12)).toEqual([5, 9]);
  });
  it("yolda rakibin tek pulu varsa kırılır", () => {
    const n = moveTo(at([4, 3], { 12: 15, 9: -1, 0: -14 }), 12, 5);
    expect([n.bar[1], n.points[9], n.points[5]]).toEqual([1, 0, 1]);
  });
  it("çiftte dört zar birden; kapı araya girerse orada durur", () => {
    expect(keys(at([2, 2, 2, 2], { 12: 15, 0: -15 }), 12)).toEqual([4, 6, 8, 10]);
    expect(keys(at([2, 2, 2, 2], { 12: 15, 6: -2, 0: -13 }), 12)).toEqual([8, 10]);
  });
  it("kırık pul girip devam edebilir; iki kırık varsa edemez", () => {
    const a = at([3, 5], { 12: 14, 0: -15 }); a.bar[0] = 1;
    expect(keys(a, BAR)).toEqual([16, 19, 21]);
    const b = at([3, 5], { 12: 13, 0: -15 }); b.bar[0] = 2;
    expect(keys(b, BAR)).toEqual([19, 21]);
  });
  it("gidilemeyen haneye oynanmaz", () => { expect(() => moveTo(at([4, 3], { 12: 15, 0: -15 }), 12, 6)).toThrow("badMove"); });
});
