import { describe, expect, it } from "vitest";
import { botStep, chooseTrump, HAND, legalCards, newBatak, nextHand, placeBid, playCard, ROUNDS, winningPlay, type BState, type Card } from "../src/batak/engine";
import { batakFrame, batakView, rotatedBatak } from "../src/batak/view";

const c = (s: Card["s"], r: number): Card => ({ id: "SHDC".indexOf(s) * 13 + r, s, r });
const names = ["Ben", "A", "B", "C"];

/** Elde belirli kâğıtlarla oyun ortası durum. */
function mid(trick: [number, Card][], hand: Card[], trump: Card["s"] = "S", broken = false): BState {
  const s = newBatak(names, [false, true, true, true], 1);
  s.phase = "play";
  s.trump = trump;
  s.trumpBroken = broken;
  s.bidder = 1;
  s.bid = 5;
  s.trick = trick.map(([seat, card]) => ({ seat, card }));
  s.current = 0;
  s.players[0].hand = hand;
  return s;
}

describe("Batak", () => {
  it("13'er kâğıt dağıtılır, 52 kâğıt farklı", () => {
    const s = newBatak(names, [false, true, true, true], 7);
    expect(s.players.every((p) => p.hand.length === HAND)).toBe(true);
    expect(new Set(s.players.flatMap((p) => p.hand.map((x) => x.id))).size).toBe(52);
    expect(s.phase).toBe("bid");
    expect(s.current).toBe(0);
  });

  it("ihale: en az 4, öncekinden büyük; herkes pas derse dağıtan 4 almak zorunda", () => {
    let s = newBatak(names, [false, true, true, true], 3);
    expect(() => placeBid(s, 3)).toThrow();
    s = placeBid(s, 0); s = placeBid(s, 0); s = placeBid(s, 0);
    expect(() => placeBid(s, 0)).toThrow();
    s = placeBid(s, 4);
    expect(s.phase).toBe("trump");
    expect(s.bidder).toBe(3);
    s = newBatak(names, [false, true, true, true], 3);
    s = placeBid(s, 5);
    expect(() => placeBid(s, 5)).toThrow();
    s = placeBid(s, 6); s = placeBid(s, 0); s = placeBid(s, 0);
    expect(s.bidder).toBe(1);
    s = chooseTrump(s, "H");
    expect(s.current).toBe(1);
    expect(s.trump).toBe("H");
  });

  it("renk izlemek ve yükseltmek zorunlu", () => {
    const s = mid([[1, c("H", 10)]], [c("H", 5), c("H", 12), c("S", 3), c("D", 1)]);
    expect(legalCards(s).map((x) => x.id)).toEqual([c("H", 12).id]);
    const s2 = mid([[1, c("H", 1)]], [c("H", 5), c("H", 12), c("S", 3)]);
    expect(legalCards(s2).map((x) => x.r).sort()).toEqual([12, 5].sort());
  });

  it("el kozlanmışsa aynı renkten herhangi biri atılır", () => {
    const s = mid([[1, c("H", 10)], [2, c("S", 2)]], [c("H", 5), c("H", 12), c("S", 3)], "S", true);
    expect(legalCards(s).length).toBe(2);
  });

  it("renk yoksa koz zorunlu, yerdeki kozdan büyüğü varsa o", () => {
    const s = mid([[1, c("H", 10)], [2, c("S", 9)]], [c("S", 5), c("S", 12), c("D", 3)], "S", true);
    expect(legalCards(s).map((x) => x.r)).toEqual([12]);
    const s2 = mid([[1, c("H", 10)]], [c("D", 3), c("C", 4)]);
    expect(legalCards(s2).length).toBe(2);
  });

  it("koz açılmadan kozla başlanmaz (yalnızca koz kalmadıysa)", () => {
    const s = mid([], [c("S", 1), c("H", 2)]);
    expect(legalCards(s).map((x) => x.s)).toEqual(["H"]);
    const s2 = mid([], [c("S", 1), c("S", 2)]);
    expect(legalCards(s2).length).toBe(2);
  });

  it("eli en büyük koz, koz yoksa rengin en büyüğü alır; As en büyük", () => {
    const t = (xs: [number, Card][]) => winningPlay(xs.map(([seat, card]) => ({ seat, card })), "S")!.seat;
    expect(t([[0, c("H", 10)], [1, c("H", 1)], [2, c("D", 1)], [3, c("H", 13)]])).toBe(1);
    expect(t([[0, c("H", 10)], [1, c("H", 1)], [2, c("S", 2)], [3, c("H", 13)]])).toBe(2);
  });

  it("bilgisayarlarla 4 el kurallara uygun biter; sayılar doğru", () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      let s = newBatak(names, [true, true, true, true], seed);
      let guard = 0;
      while (s.phase !== "over" && guard++ < 1000) {
        if (s.phase === "handEnd") {
          const r = s.results[s.results.length - 1];
          expect(r.tricks.reduce((a, b) => a + b, 0)).toBe(HAND);
          s = nextHand(s);
          continue;
        }
        if (s.phase === "play") {
          const legal = legalCards(s).map((x) => x.id);
          const seat = s.current;
          const had = s.players[seat].hand.map((x) => x.id);
          s = botStep(s);
          const left = new Set(s.players[seat].hand.map((x) => x.id));
          expect(legal).toContain(had.find((id) => !left.has(id)));
        } else s = botStep(s);
      }
      expect(s.phase).toBe("over");
      expect(s.results.length).toBe(ROUNDS);
      s.results.forEach((r) => {
        r.delta.forEach((d, i) => expect(d).toBe(i === r.bidder ? (r.tricks[i] >= r.bid ? r.tricks[i] : -r.bid) : r.tricks[i]));
      });
      s.players.forEach((p, i) => expect(p.score).toBe(s.results.reduce((a, r) => a + r.delta[i], 0)));
    }
  });

  it("kurala uymayan kâğıt atılamaz", () => {
    const s = mid([[1, c("H", 10)]], [c("H", 5), c("H", 12), c("S", 3)]);
    expect(() => playCard(s, c("H", 5).id)).toThrow("batakRule");
  });

  it("çevrimiçi görünüm: eller ve tohum yok; kare kare gösterim gerçek oyunla aynı; koltuk döndürme tutarlı", () => {
    let s = newBatak(names, [true, true, true, true], 42);
    let guard = 0;
    while (s.phase !== "over" && guard++ < 1000) {
      const states: BState[] = [];
      while (s.phase === "bid" || s.phase === "trump") s = botStep(s);
      states.push(s);
      while (s.phase === "play") { s = botStep(s); states.push(s); }
      const last = batakView(s);
      expect(JSON.stringify(last)).not.toMatch(/"hand"|"seed"/);
      expect(last.log).toHaveLength(52);
      states.forEach((st, n) => expect(batakFrame(last, n)).toEqual({ ...batakView(st), log: last.log }));
      const r = rotatedBatak(last, 2);
      expect(r.players[0]).toEqual(last.players[2]);
      expect(r.results.at(-1)!.delta[0]).toBe(last.results.at(-1)!.delta[2]);
      expect(r.players[r.bidder!].name).toBe(last.players[last.bidder!].name);
      for (let seat = 0; seat < 4; seat++) expect(rotatedBatak(rotatedBatak(last, seat), (4 - seat) % 4)).toEqual(last);
      if (s.phase === "handEnd") s = nextHand(s);
    }
    expect(s.phase).toBe("over");
  });
});
