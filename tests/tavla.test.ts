import { describe, expect, it } from "vitest";
import { apply, botStep, legalSteps, move, newTavla, OFF, BAR, pips, roll, endTurn, type TState } from "../src/tavla/engine";

const base = (): TState => ({ ...newTavla(["A", "B"], [false, true], 1), points: Array(24).fill(0), bar: [0, 0], off: [0, 0], current: 0, phase: "move", dice: [], rolled: [], moved: [] });

describe("tavla", () => {
  it("başlangıç: 15'er pul, pip 167, açılışta farklı iki zar", () => {
    const st = newTavla(["A", "B"], [false, true], 42);
    expect(st.points.filter((v) => v > 0).reduce((a, b) => a + b, 0)).toBe(15);
    expect(-st.points.filter((v) => v < 0).reduce((a, b) => a + b, 0)).toBe(15);
    expect(pips(st, 0)).toBe(167);
    expect(pips(st, 1)).toBe(167);
    // Başlayan oyuncu önce zarı kendisi atar; ilk atış açılış zarlarıdır (farklı iki zar)
    expect(st.phase).toBe("roll");
    const r = roll(st);
    expect(r.rolled[0]).not.toBe(r.rolled[1]);
    expect(r.rolled).toEqual(st.opening);
  });
  it("kırılan pul bar'a gider; bar'daki pul önce girer", () => {
    const st = { ...base(), dice: [3, 1] };
    st.points[10] = 2; st.points[7] = -1; st.points[0] = -1;
    const n = move(st, 10, 7);
    expect(n.bar[1]).toBe(1);
    expect(n.points[7]).toBe(1);
    const b = { ...n, current: 1 as const, dice: [2, 5] };
    expect(legalSteps(b).every((m) => m.from === BAR)).toBe(true);
  });
  it("iki pullu rakip haneye konulmaz", () => {
    const st = { ...base(), dice: [3, 3, 3, 3] };
    st.points[10] = 1; st.points[7] = -2; st.points[0] = -13;
    expect(legalSteps(st).length).toBe(0);
  });
  it("toplama: büyük zarla en yüksek haneden toplanır", () => {
    const st = { ...base(), dice: [6, 1] };
    st.points[2] = 2; st.points[0] = 13; st.points[20] = -15;
    expect(legalSteps(st).some((m) => m.from === 2 && m.to === OFF && m.die === 6)).toBe(true);
  });
  it("ev dışında pul varken toplanmaz", () => {
    const st = { ...base(), dice: [1, 2] };
    st.points[0] = 14; st.points[8] = 1; st.points[20] = -15;
    expect(legalSteps(st).some((m) => m.to === OFF)).toBe(false);
  });
  it("tek zar oynanabiliyorsa büyük zar oynanır", () => {
    const st = { ...base(), dice: [6, 2] };
    // 13'teki pul: 2 ile 11'e gidebilir ama sonra 6 yok; 6 ile 7'ye gider, sonra 2 ile 5 kapalı
    st.points[13] = 1; st.points[11] = -2; st.points[5] = -2; st.points[9] = -2; st.points[3] = -2; st.points[23] = -7;
    const l = legalSteps(st);
    expect(l.length).toBeGreaterThan(0);
    expect(l.every((m) => m.die === 6)).toBe(true);
  });
  it("bilgisayara karşı oyun sonuna kadar oynanır (iki taraf bot)", () => {
    for (const seed of [1, 7, 99]) {
      let st = newTavla(["A", "B"], [true, true], seed);
      let k = 0;
      while (st.phase !== "over" && k++ < 5000) st = botStep(st);
      expect(st.phase).toBe("over");
      expect(st.off[st.winner!]).toBe(15);
    }
  });
  it("zar ve tur akışı", () => {
    let st = newTavla(["A", "B"], [false, true], 3);
    while (legalSteps(st).length) { const m = legalSteps(st)[0]; st = move(st, m.from, m.to); }
    st = endTurn(st);
    expect(st.phase).toBe("roll");
    st = roll(st);
    expect(st.dice.length === 2 || st.dice.length === 4).toBe(true);
    void apply;
  });
});

import { chipsListAllowed, pickFavorite, rateListAllowed } from "../src/favorite";
describe("tavla ve liderlik listeleri", () => {
  it("en çok oynadığı oyun Tavla olan en çok çip listesine giremez (oran listesine girebilir)", () => {
    const c = { tables: 30, w101: 2, uzay: 0, cifte: 0, pisti: 0, tavla: 20 };
    expect(pickFavorite(c)).toBe("tavla");
    expect(chipsListAllowed(c)).toBe(false);
    expect(rateListAllowed(c)).toBe(true);
    const d = { tables: 30, w101: 2, uzay: 0, cifte: 0, pisti: 0, tavla: 5 };
    expect(pickFavorite(d)).toBe("okey");
    expect(chipsListAllowed(d)).toBe(true);
  });
});
