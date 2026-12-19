import { describe, expect, it } from "vitest";
import { JACK, botStep, cardPoints, newPisti, playCard, scores, type Card, type PState } from "../src/pisti/engine";

const card = (id: number, s: Card["s"], r: number): Card => ({ id, s, r });
/** Elle kurulmuş durum (ortada ve ellerde verilen kâğıtlar). */
function setup(pile: Card[], h0: Card[], h1: Card[], deck: Card[] = []): PState {
  const s = newPisti(["A", "B"], [false, true], 1);
  return { ...s, pile, closed: 0, deck, players: [{ ...s.players[0], hand: h0 }, { ...s.players[1], hand: h1 }] };
}

describe("Pişti", () => {
  it("dağıtım: 52 kâğıt; ortada 4 (en üstteki Vale değil), herkese 4, destede 40", () => {
    for (let seed = 1; seed < 200; seed++) {
      const s = newPisti(["A", "B"], [false, true], seed);
      expect(s.pile.length).toBe(4);
      expect(s.pile[3].r).not.toBe(JACK);
      expect(s.players.map((p) => p.hand.length)).toEqual([4, 4]);
      expect(s.deck.length).toBe(40);
      const ids = new Set([...s.deck, ...s.pile, ...s.players.flatMap((p) => p.hand)].map((c) => c.id));
      expect(ids.size).toBe(52);
    }
  });
  it("sayılar: As ve Vale 1, sinek 2'li 2, karo 10'lu 3", () => {
    expect([cardPoints(card(1, "S", 1)), cardPoints(card(2, "H", JACK)), cardPoints(card(3, "C", 2)), cardPoints(card(4, "D", 10)), cardPoints(card(5, "H", 10))]).toEqual([1, 1, 2, 3, 0]);
  });
  it("aynı değerle alır; tek kâğıt varken pişti (10), Vale ile Vale piştisi (20)", () => {
    let s = setup([card(1, "S", 5)], [card(2, "H", 5), card(9, "S", 9)], [card(3, "C", 7), card(10, "C", 8)]);
    s = playCard(s, 2);
    expect(s.players[0].taken.length).toBe(2);
    expect(s.players[0].pisti).toBe(1);
    expect(s.last).toMatchObject({ took: 2, pisti: 10 });
    s = setup([card(1, "S", JACK)], [card(2, "H", JACK), card(9, "S", 9)], [card(3, "C", 7), card(10, "C", 8)]);
    s = playCard(s, 2);
    expect([s.players[0].jpisti, s.last?.pisti]).toEqual([1, 20]);
  });
  it("Vale ortadakilerin hepsini alır (birden çok kâğıt: pişti değil); tek kâğıdı Vale ile almak pişti değil", () => {
    let s = setup([card(1, "S", 5), card(4, "D", 3)], [card(2, "H", JACK), card(9, "S", 9)], [card(3, "C", 7), card(10, "C", 8)]);
    s = playCard(s, 2);
    expect([s.players[0].taken.length, s.players[0].pisti, s.pile.length]).toEqual([3, 0, 0]);
    s = setup([card(1, "S", 5)], [card(2, "H", JACK), card(9, "S", 9)], [card(3, "C", 7), card(10, "C", 8)]);
    s = playCard(s, 2);
    expect([s.players[0].taken.length, s.players[0].pisti, s.players[0].jpisti]).toEqual([2, 0, 0]);
  });
  it("almayan kâğıt ortaya eklenir, sıra geçer; olmayan kâğıt atılamaz", () => {
    let s = setup([card(1, "S", 5)], [card(2, "H", 6), card(9, "S", 9)], [card(3, "C", 7), card(10, "C", 8)]);
    s = playCard(s, 2);
    expect([s.pile.length, s.current]).toEqual([2, 1]);
    expect(() => playCard(s, 9)).toThrow();
  });
  it("tam oyun: 52 kâğıt dağılır, ortada kalanlar son alana gider, kazanan en çok sayı yapan", () => {
    for (let seed = 1; seed < 60; seed++) {
      let s = newPisti(["A", "B"], [true, true], seed);
      let guard = 0;
      while (s.phase === "play" && guard++ < 100) s = botStep(s);
      expect(s.phase).toBe("over");
      expect(s.turns).toBe(48);
      expect(s.players.reduce((a, p) => a + p.taken.length, 0)).toBe(52);
      const sc = scores(s);
      // En çok kâğıt 3 sayısı eşitlikte (26-26) verilmez; kâğıtların sayısı 4 As + 4 Vale + 2 + 3 = 13
      expect(sc.reduce((a, x) => a + x.points, 0)).toBe(13);
      const t = sc.map((x) => x.total);
      expect(s.winner).toBe(t[0] === t[1] ? null : t[0] > t[1] ? 0 : 1);
    }
  });
});
