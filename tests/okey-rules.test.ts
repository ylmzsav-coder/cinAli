/**
 * Okey ve 101 Okey kuralları ve çip düzeni (kullanıcının isteği, 24.12.2026: oyunun sonucunu ve çipi doğrudan
 * etkileyen kısımlar testle korunur). Ekran düzeni (masalar, ıstaka, sohbet, mikrofon) tests/e2e/run.cjs'te.
 */
import { describe, expect, it } from "vitest";
import { MATCH_TURN_SECONDS, NUM_OKEY_STAKES } from "../src/economy/config";
import {
  attach, canTakeDiscard, discard, drawDeck, drawDiscard, handSum, isWild, layAll, layOn, layOnto, newGame, open, real,
  type Mode, type OState, type Tile,
} from "../src/okey/engine";

const ok = { c: 0, n: 5 }; // okey: sarı 5 (gösterge sarı 4)
let id = 5000;
const T = (c: number, n: number): Tile => ({ id: id++, c, n });
const OKEY = (): Tile => ({ id: id++, c: 0, n: 5 });
const FAKE = (): Tile => ({ id: id++, c: -1, n: 0, fake: true });

/** Elleri ve sırayı elle kurulmuş bir masa: oyuncu 0 sırada, taş atacak. */
function table(mode: Mode, hand: Tile[], opts: Partial<OState> = {}): OState {
  const g = newGame(mode, ["Ben", "B", "C", "D"], 7);
  const filler = (k: number) => Array.from({ length: mode === "okey" ? 14 : 21 }, (_, i) => T((k + i) % 4, (i % 13) + 1));
  return {
    ...g,
    okey: ok,
    indicator: { id: id++, c: 0, n: 4 },
    players: g.players.map((p, i) => ({ ...p, hand: i === 0 ? hand : filler(i), discards: [], opened: false })),
    deck: Array.from({ length: 20 }, (_, i) => T(i % 4, (i % 13) + 1)),
    current: 0,
    step: "discard",
    phase: "play",
    melds: [],
    winner: null,
    ...opts,
  };
}

describe("okey taşı ve gösterge", () => {
  it("okey göstergenin bir üstü; 13'ün üstü 1", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const g = newGame("okey", ["a", "b", "c", "d"], seed);
      expect(g.indicator.fake).toBeFalsy();
      expect(g.okey.c).toBe(g.indicator.c);
      expect(g.okey.n).toBe(g.indicator.n === 13 ? 1 : g.indicator.n + 1);
    }
  });
  it("okey her taşın yerine geçer; sahte okey okeyin değerini alır", () => {
    expect(isWild(OKEY(), ok)).toBe(true);
    expect(isWild(FAKE(), ok)).toBe(false);
    expect(real(FAKE(), ok)).toEqual({ c: 0, n: 5 });
    expect(attach([T(2, 6), T(2, 7), T(2, 8)], OKEY(), ok)).not.toBeNull(); // okey sona ya da başa işlenir
    expect(attach([T(1, 9), T(2, 9), T(3, 9)], T(0, 9), ok)).not.toBeNull(); // dördüncü renk
    expect(attach([T(1, 9), T(2, 9), T(3, 9)], T(1, 9), ok)).toBeNull(); // aynı renk iki kez olmaz
  });
  it("ceza puanı: okey 0 sayılır, sahte okey okeyin değeri", () => {
    expect(handSum([T(1, 10), OKEY(), FAKE()], ok)).toBe(15);
  });
});

describe("Okey: bitirme", () => {
  it("dağıtan 15 taşla başlar ve önce taş atar", () => {
    const g = newGame("okey", ["a", "b", "c", "d"], 3);
    expect(g.players[g.current].hand.length).toBe(15);
    expect(g.step).toBe("discard");
  });
  it("el bitmeden 'bitir' denemesi geri çevrilir", () => {
    const hand = [T(1, 1), T(1, 2), T(1, 3), T(2, 7), T(3, 7), T(1, 7), T(3, 10), T(3, 11), T(0, 1), T(3, 13), T(2, 4), T(2, 5), T(2, 6), T(2, 8), T(0, 9)];
    expect(() => discard(table("okey", hand), hand[14].id, true)).toThrow("notFinished");
  });
  it("son taşı atarak biten oyuncu kazanır (okeyle de)", () => {
    const hand = [T(1, 1), T(1, 2), T(1, 3), T(2, 7), T(3, 7), T(1, 7), T(3, 10), T(3, 11), OKEY(), T(3, 13), T(2, 3), T(2, 4), T(2, 5), T(2, 6)];
    hand.push(T(0, 12)); // 15. taş atılacak
    const n = discard(table("okey", hand), hand[14].id, true);
    expect(n.phase).toBe("over");
    expect(n.winner).toBe(0);
    expect(n.reason).toBe("finish");
  });
  it("deste biterse kazanan yok (girişler iade)", () => {
    const st = table("okey", [T(1, 1), T(2, 2)], { step: "draw", deck: [] });
    const n = drawDeck(st);
    expect(n.phase).toBe("over");
    expect(n.winner).toBeNull();
  });
  it("okeyde soldakinin attığı taş her zaman alınabilir", () => {
    const st = table("okey", [T(1, 1)], { step: "draw" });
    st.players[3].discards = [T(2, 2)];
    expect(canTakeDiscard(st)).toBe(true);
  });
});

describe("101 Okey: açma", () => {
  // 11-12-13 (36) + 10-10-10 (30) + 7-8-9 (24) = 90; + 12-12-12 (36) = 126
  const high = () => [[T(1, 11), T(1, 12), T(1, 13)], [T(2, 10), T(3, 10), T(0, 10)], [T(2, 7), T(2, 8), T(2, 9)], [T(1, 12), T(2, 12), T(3, 12)]];
  it("101 altında açılamaz", () => {
    const g = high().slice(0, 3);
    const st = table("101", [...g.flat(), T(3, 1)]);
    expect(() => open(st, g)).toThrow("need101");
  });
  it("101 ve üstüyle açılır; perler masaya iner", () => {
    const g = high();
    const st = table("101", [...g.flat(), T(3, 1), T(3, 2)]);
    const n = open(st, g);
    expect(n.players[0].opened).toBe(true);
    expect(n.melds.length).toBe(4);
    expect(n.players[0].hand.length).toBe(2);
  });
  it("geçersiz per sayılmaz", () => {
    const g = high();
    g[0] = [T(1, 11), T(2, 12), T(1, 13)];
    const st = table("101", [...g.flat(), T(3, 1)]);
    expect(() => open(st, g)).toThrow("need101");
  });
  it("çifte açma: en az 5 çift gerekir", () => {
    const pairs = [1, 2, 3, 4, 6].map((n) => [T(3, n), T(3, n)]);
    const st = table("101", [...pairs.flat(), T(1, 9)]);
    expect(() => open(st, pairs.slice(0, 4), true)).toThrow("needPairs");
    const n = open(st, pairs, true);
    expect(n.players[0].opened).toBe(true);
    expect(n.players[0].openedPairs).toBe(true);
  });
  it("açarken elde atılacak bir taş kalmalı", () => {
    const g = high();
    expect(() => open(table("101", g.flat()), g)).toThrow("keepOne");
  });
  it("açmamış oyuncu yerdeki taşı ancak onunla açabilecekse alır; aldıysa açmadan taş atamaz", () => {
    const g = high();
    const hand = [...g.slice(0, 3).flat(), T(1, 12), T(2, 12), T(0, 1)];
    const st = table("101", hand, { step: "draw" });
    st.players[3].discards = [T(0, 2)];
    expect(canTakeDiscard(st)).toBe(false); // 90 + (2 işe yaramaz) < 101
    st.players[3].discards = [T(3, 12)]; // 12-12-12 tamamlanır: 126
    expect(canTakeDiscard(st)).toBe(true);
    const n = drawDiscard(st);
    expect(() => discard(n, hand[hand.length - 1].id)).toThrow("mustOpen");
  });
  it("açmış oyuncu masadaki pere taş işler", () => {
    const g = high();
    const n = open(table("101", [...g.flat(), T(1, 10), T(3, 2)]), g);
    const mi = n.melds.findIndex((m) => m.tiles.some((t) => t.n === 11));
    const m = layOn(n, mi, n.players[0].hand.find((t) => t.n === 10)!.id); // 10-11-12-13
    expect(m.melds[mi].tiles.length).toBe(4);
    expect(m.players[0].hand.length).toBe(1);
  });
  it("açmış oyuncu son taşını atınca kazanır", () => {
    const g = high();
    const n = open(table("101", [...g.flat(), T(3, 2)]), g);
    const e = discard(n, n.players[0].hand[0].id);
    expect(e.phase).toBe("over");
    expect(e.winner).toBe(0);
  });
  it("deste biterse ceza: açmayan 202, açan elindeki taşların toplamı; en az cezalı kazanır", () => {
    const st = table("101", [T(1, 3), T(2, 4)], { step: "draw", deck: [] });
    st.players[0].opened = true; // 3 + 4 = 7
    st.players[1].opened = true;
    st.players[1].hand = [T(1, 13), T(2, 13)]; // 26
    const n = drawDeck(st);
    expect(n.phase).toBe("over");
    expect(n.penalties).toEqual([7, 26, 202, 202]);
    expect(n.winner).toBe(0);
  });
});

describe("Okey ve 101 Okey: masalar ve süre", () => {
  it("masalar 100 / 1.000 / 5.000, kazanana giriş × 4", () => {
    expect(NUM_OKEY_STAKES.map((s) => s.entry)).toEqual([100, 1000, 5000]);
    for (const s of NUM_OKEY_STAKES) expect(s.prize).toBe(s.entry * 4);
  });
  it("hamle süresi 38 sn (19 × 2)", () => {
    expect(MATCH_TURN_SECONDS).toBe(38);
  });
});

describe("101: okey değiştirme ve işleme (kullanıcının isteği, 26.12.2026)", () => {
  it("masadaki okeyin yerine geçtiği taşı koyan okeyi eline alır; per aynı kalır", () => {
    const red12 = T(1, 12), keep = T(3, 2);
    const w = OKEY();
    const st = table("101", [red12, keep], { melds: [{ tiles: [T(0, 12), T(2, 12), w, T(3, 12)], kind: "set", owner: 1 }] });
    st.players[0].opened = true;
    const n = layOnto(st, 0, red12.id);
    expect(n.players[0].hand.map((x) => x.id).sort()).toEqual([keep.id, w.id].sort());
    expect(n.melds[0].tiles.map((x) => x.id)).toContain(red12.id);
    expect(n.melds[0].tiles.some((x) => isWild(x, n.okey))).toBe(false);
  });
  it("seride okeyin yerine geçen taş: 7-OKEY-9'a 8 koyunca okey ele gelir; yanlış taş olmaz", () => {
    const b8 = T(2, 8), b10 = T(1, 10), keep = T(3, 2), w = OKEY();
    const st = table("101", [b8, b10, keep], { melds: [{ tiles: [T(2, 7), w, T(2, 9)], kind: "run", owner: 1 }] });
    st.players[0].opened = true;
    expect(() => layOnto(st, 0, b10.id)).toThrow();
    const n = layOnto(st, 0, b8.id);
    expect(n.players[0].hand.some((x) => x.id === w.id)).toBe(true);
  });
  it("\"İşle\" düğmesi okeyi de değiştirir; işlenecek bir şey yoksa uyarı verir", () => {
    const red12 = T(1, 12), keep = T(3, 2), w = OKEY();
    const st = table("101", [red12, keep], { melds: [{ tiles: [T(0, 12), T(2, 12), w, T(3, 12)], kind: "set", owner: 1 }] });
    st.players[0].opened = true;
    expect(layAll(st).players[0].hand.some((x) => x.id === w.id)).toBe(true);
    const none = table("101", [T(3, 2), T(3, 6)], { melds: [{ tiles: [T(0, 12), T(2, 12), T(3, 12)], kind: "set", owner: 1 }] });
    none.players[0].opened = true;
    expect(() => layAll(none)).toThrow("nothingToLay");
  });
});
