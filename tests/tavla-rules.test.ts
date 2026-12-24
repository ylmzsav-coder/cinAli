/**
 * Tavla kuralları ve masa düzeni (kullanıcının isteği, 24.12.2026): kırık pul, kapalı ev, çift zar, toplama,
 * mars, geri alma, tur sonu; masa 100 → 200, hamle 57 sn.
 */
import { describe, expect, it } from "vitest";
import { TAVLA_STAKES, TAVLA_TURN_SECONDS } from "../src/economy/config";
import { BAR, OFF, endTurn, legalSteps, move, newTavla, roll, undoTurn, type TState } from "../src/tavla/engine";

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
