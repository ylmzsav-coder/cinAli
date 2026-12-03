// Kelime Düellosu: dağıtım, Eli Aç (ıstaka 14'e tamamlanır), taş çek + taş at, pas ve oyun sonu.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Dictionary } from "../src/game/dictionary";
import { setGameLang } from "../src/game/lang";
import { DUEL_BOT_OPEN_TURN, duelCheckTimeout, duelTimeLeft, DUEL_HAND, DUEL_OPEN_NEED, duelBotStep, duelEndTurn, duelDraw, duelDiscard, duelTake, duelExtend, duelOpen, duelPass, newDuel, duelHasMove } from "../src/game/duel";
import type { GameState } from "../src/game/engine";

setGameLang("tr");
const dict = Dictionary.fromText(readFileSync("public/dict/tr.txt", "utf-8"));
const count = (s: GameState) => s.deck.length + s.players.reduce((n, p) => n + p.rack.length, 0) + s.table.reduce((n, w) => n + w.tiles.length, 0) + s.discards.reduce((n, d) => n + d.length, 0);

/** Sıradaki oyuncunun ıstakasına verilen harfleri desteden koyar. */
function withRack(s: GameState, letters: string[]): GameState {
  const g = structuredClone(s);
  const p = g.players[g.current];
  // Bu testler eli açmış oyuncuyla oynanır (açma eşiği ayrı testte)
  for (const q of g.players) q.opened = true;
  g.deck.push(...p.rack);
  p.rack = letters.map((L) => g.deck.splice(g.deck.findIndex((t) => t.letter === L), 1)[0]);
  while (p.rack.length < DUEL_HAND) p.rack.push(g.deck.splice(g.deck.findIndex((t) => t.letter === "Ğ" || t.letter === "J"), 1)[0] ?? g.deck.shift()!);
  return g;
}

describe("Kelime Düellosu", () => {
  it("herkese 14 taş, toplam 106", () => {
    const s = newDuel(["A", "B"], [false, true], 5);
    expect(s.players.map((p) => p.rack.length)).toEqual([14, 14]);
    expect(count(s)).toBe(106);
    expect(s.duel).toBe(true);
  });

  it("Eli Aç (eli açmış oyuncu): tek kelime yeter, puan haneye yazılır, ıstaka 14'e tamamlanır, sıra geçer", () => {
    let s = withRack(newDuel(["A", "B"], [false, true], 7), ["K", "A", "L"]);
    const me = s.current;
    const ids = s.players[me].rack.slice(0, 3).map((t) => t.id);
    s = duelOpen(dict, s, [{ tileIds: ids }]);
    expect(s.players[me].points).toBe(14 + 1 + 15);
    expect(s.players[me].rack.length).toBe(DUEL_HAND);
    expect(s.current).not.toBe(me);
    expect(s.table.map((w) => w.owner)).toEqual([me]);
    expect(count(s)).toBe(106);
  });

  it("en az 3 harf: 2 harfli kelime (EV) açılmaz", () => {
    const s = withRack(newDuel(["A", "B"], [false, true], 9), ["E", "V"]);
    expect(s.minWord).toBe(3);
    const ids = s.players[s.current].rack.slice(0, 2).map((t) => t.id);
    expect(() => duelOpen(dict, s, [{ tileIds: ids }])).toThrow();
  });

  it("sözlükte olmayan kelime açılmaz", () => {
    const s = withRack(newDuel(["A", "B"], [false, true], 9), ["Ğ", "J"]);
    const ids = s.players[s.current].rack.slice(0, 2).map((t) => t.id);
    expect(() => duelOpen(dict, s, [{ tileIds: ids }])).toThrow();
  });

  it("taş çek + taş at: çekmeden atılmaz, çekince ıstaka 15, atınca 14 ve sıra geçer; destede taş varken pas yok", () => {
    let s = newDuel(["A", "B"], [false, true], 11);
    const me = s.current;
    expect(() => duelDiscard(s, s.players[me].rack[0].id)).toThrow("duelDrawFirst");
    expect(() => duelPass(s)).toThrow("duelDrawFirst");
    const deck = s.deck.length;
    s = duelDraw(s);
    expect(s.players[me].rack.length).toBe(DUEL_HAND + 1);
    expect(s.deck.length).toBe(deck - 1);
    expect(() => duelDraw(s)).toThrow();
    const out = s.players[me].rack[3].id;
    s = duelDiscard(s, out);
    expect(s.players[me].rack.length).toBe(DUEL_HAND);
    expect(s.discards[me].map((t) => t.id)).toEqual([out]);
    expect(s.current).not.toBe(me);
    expect(s.drew).toBe(false);
    expect(count(s)).toBe(106);
  });

  it("rakibin attığı taş desteden çekmek yerine alınabilir; sonra taş atınca sıra geçer", () => {
    let s = newDuel(["A", "B"], [false, true], 21);
    const a = s.current;
    s = duelDraw(s);
    const out = s.players[a].rack[0];
    s = duelDiscard(s, out.id);
    const b = s.current;
    const deck = s.deck.length;
    s = duelTake(s);
    expect(s.players[b].rack.map((t) => t.id)).toContain(out.id);
    expect(s.deck.length).toBe(deck);
    expect(s.discards[a].length).toBe(0);
    expect(() => duelTake(s)).toThrow();
    s = duelDiscard(s, s.players[b].rack[0].id);
    expect(s.current).toBe(a);
    expect(() => duelTake(newDuel(["A", "B"], [false, true], 22))).toThrow("noTileToTake");
    expect(count(s)).toBe(106);
  });

  it("çektikten sonra açılan kelimeyle sıra bitmez; açılan taş kadar taş hemen gelir, taş atınca sıra geçer", () => {
    let s = withRack(newDuel(["A", "B"], [false, true], 7), ["K", "A", "L"]);
    const me = s.current;
    s = duelDraw(s);
    s = duelOpen(dict, s, [{ tileIds: s.players[me].rack.slice(0, 3).map((t) => t.id) }]);
    expect(s.current).toBe(me);
    expect(s.players[me].rack.length).toBe(DUEL_HAND + 1);
    expect(() => duelEndTurn(s)).toThrow("duelDiscardFirst");
    s = duelDiscard(s, s.players[me].rack[0].id);
    expect(s.current).not.toBe(me);
    expect(s.players[me].rack.length).toBe(DUEL_HAND);
    expect(count(s)).toBe(106);
  });

  it("deste bitince iki oyuncu arka arkaya pas geçerse oyun biter", () => {
    let s = newDuel(["A", "B"], [false, true], 13);
    s = { ...s, deck: [] };
    for (let k = 0; k < 2; k++) s = duelPass(s);
    expect(s.phase).toBe("gameOver");
    expect(s.lastResult?.winner).toBeNull(); // 0-0 berabere
  });

  it("bilgisayarlar oyunu bitirir; taş kaybolmaz; kazanan en çok puanlı", () => {
    for (let seed = 1; seed <= 8; seed++) {
      let s = newDuel(["A", "B"], [true, true], seed * 17);
      let k = 0;
      while (s.phase !== "gameOver" && k++ < 3000) {
        s = duelBotStep(dict, s, seed % 2 ? "orta" : "zor");
        expect(count(s)).toBe(106);
      }
      expect(s.phase).toBe("gameOver");
      const pts = s.players.map((p) => p.points ?? 0);
      const w = s.lastResult!.winner;
      if (w !== null) expect(pts[w]).toBe(Math.max(...pts));
      else expect(pts[0]).toBe(pts[1]);
    }
  });

  it("işlek: rakibin kelimesine harf eklenir, harflerin değeri işleyene yazılır; Bitir sırayı bitirir (pas sayılmaz)", () => {
    let s = withRack(newDuel(["A", "B"], [false, true], 11), ["K", "A", "L"]);
    const a = s.current;
    const ids = s.players[a].rack.slice(0, 3).map((t) => t.id);
    s = duelOpen(dict, s, [{ tileIds: ids }]); // KAL
    s = withRack(s, ["E", "M"]);
    const b = s.current;
    const before = s.players[b].points ?? 0;
    const add = s.players[b].rack.slice(0, 2).map((t) => t.id);
    s = duelExtend(dict, s, s.table[0].id, "end", { tileIds: add }); // KALEM
    expect(s.table[0].tiles.map((x) => x.letter).join("")).toBe("KALEM");
    expect(s.players[b].points).toBe(before + 6 + 16);
    expect(s.current).toBe(b);
    expect(s.players[b].rack.length).toBe(DUEL_HAND); // işlenen 2 taş kadar hemen gelir
    s = duelEndTurn(s);
    expect(s.current).toBe(a);
    expect(s.players[b].rack.length).toBe(DUEL_HAND);
    expect(s.passes).toBe(0);
    expect(count(s)).toBe(106);
  });

  it("işlek: sözlükte olmayan kelime reddedilir", () => {
    let s = withRack(newDuel(["A", "B"], [false, true], 13), ["K", "A", "L"]);
    s = duelOpen(dict, s, [{ tileIds: s.players[s.current].rack.slice(0, 3).map((t) => t.id) }]);
    s = withRack(s, ["F"]); // KALF yok
    expect(() => duelExtend(dict, s, s.table[0].id, "end", { tileIds: [s.players[s.current].rack[0].id] })).toThrow();
  });

  it("el açma: ilk açışta en az 101 puan; açmayan işlek yapamaz", () => {
    let s = newDuel(["A", "B"], [false, true], 17);
    expect(s.openNeed).toBe(DUEL_OPEN_NEED);
    const g = structuredClone(s);
    const p = g.players[g.current];
    g.deck.push(...p.rack);
    p.rack = ["K", "A", "L"].map((L) => g.deck.splice(g.deck.findIndex((t) => t.letter === L), 1)[0]);
    while (p.rack.length < DUEL_HAND) p.rack.push(g.deck.shift()!);
    expect(() => duelOpen(dict, g, [{ tileIds: p.rack.slice(0, 3).map((t) => t.id) }])).toThrow("duelOpenNeeds");
    const h = withRack(s, ["K", "A", "L"]);
    h.players.forEach((q) => (q.opened = false));
    const opened = duelOpen(dict, { ...h, players: h.players.map((q, i) => (i === h.current ? { ...q, opened: true } : q)) }, [{ tileIds: h.players[h.current].rack.slice(0, 3).map((t) => t.id) }]);
    // rakip eli açmadı: işlek yapamaz
    const r = opened.players[opened.current];
    expect(() => duelExtend(dict, opened, opened.table[0].id, "end", { tileIds: [r.rack[0].id] })).toThrow("mustOpenFirst");
  });

  it("bilgisayar açabilse de seviyesine göre bekler (kolay 4., orta 3., zor 2. sırasında açar)", () => {
    for (const lvl of ["kolay", "orta", "zor"] as const) {
      for (let seed = 1; seed <= 10; seed++) {
        let s = newDuel(["A", "B"], [true, true], 500 + seed);
        const bot = s.current;
        let k = 0;
        while (!s.players[bot].opened && s.phase !== "gameOver" && k++ < 200) s = duelBotStep(dict, s, lvl);
        if (s.players[bot].opened) expect((s.turnsDone?.[bot] ?? 0) + 1, `${lvl} ${seed}`).toBeGreaterThanOrEqual(DUEL_BOT_OPEN_TURN[lvl]);
      }
    }
  });

  it("36 saat hamle yapmayan kaybeder, rakibi kazanır", () => {
    const s = newDuel(["A", "B"], [false, true], 19);
    const me = s.current;
    expect(duelCheckTimeout(s, s.turnAt! + 35 * 3600_000)).toBe(s);
    expect(duelTimeLeft(s, s.turnAt! + 35 * 3600_000)).toBe(3600_000);
    const over = duelCheckTimeout(s, s.turnAt! + 36 * 3600_000);
    expect(over.phase).toBe("gameOver");
    expect(over.lastResult?.reason).toBe("timeout");
    expect(over.lastResult?.winner).toBe(me === 0 ? 1 : 0);
  });
});

describe("düello bildirimleri", () => {
  it("rakip 2–8 dakika düşünür, sonra sıra oyuncuya geçmiş sayılır; süre o andan işler", async () => {
    const { duelThinkMs, duelMyTurn, duelOppReadyAt, duelsMyTurnCount } = await import("../src/duelNotify");
    const { duelCheckTimeout, newDuel } = await import("../src/game/duel");
    const s = newDuel(["Sen", "Rakip"], [false, true], 42);
    s.current = 1;
    s.turnAt = 1_000_000;
    const think = duelThinkMs(s);
    expect(think).toBeGreaterThanOrEqual(2 * 60_000);
    expect(think).toBeLessThanOrEqual(8 * 60_000);
    expect(duelMyTurn(s, s.turnAt + think - 1)).toBe(false);
    expect(duelMyTurn(s, s.turnAt + think)).toBe(true);
    expect(duelsMyTurnCount([{ state: s } as never], s.turnAt + think)).toBe(1);
    const ready = duelOppReadyAt(s)!;
    // Rakibin hamlesinden sonra 36 saat geçince sırası gelen oyuncu kaybeder
    const H = 36 * 3600_000;
    expect(duelCheckTimeout(s, ready + H - 1, ready, s.current)).toBe(s);
    const end = duelCheckTimeout(s, ready + H, ready, s.current);
    expect(end.phase).toBe("gameOver");
    expect(end.lastResult?.winner).toBe(1);
  });
});

describe("deste bitince", () => {
  it("hamlesi olmayan oyuncu Pas'a basar; rakibin de hamlesi yoksa oyun hemen biter", () => {
    let s = newDuel(["Sen", "Rakip"], [false, true], 77);
    const g = structuredClone(s);
    for (const q of g.players) q.opened = true;
    // İki oyuncuya da kelime kurulamayan taşlar, deste boş, masada kelime yok
    const pick = (L: string) => g.deck.splice(g.deck.findIndex((t) => t.letter === L), 1)[0];
    g.deck.push(...g.players[0].rack, ...g.players[1].rack);
    g.players[0].rack = ["Ğ", "Ğ"].map(pick);
    g.players[1].rack = ["J", "Ğ"].map(pick).filter(Boolean);
    g.deck = [];
    g.current = 0;
    s = g;
    expect(duelHasMove(dict, s, 0)).toBe(false);
    s = duelPass(s);
    expect(s.current).toBe(1);
    expect(s.phase).toBe("play");
    s = duelBotStep(dict, s, "orta");
    expect(s.phase).toBe("gameOver");
  });

  it("kelime kurabilen oyuncunun hamlesi var sayılır", () => {
    const s = withRack(newDuel(["Sen", "Rakip"], [false, true], 78), ["K", "A", "L"]);
    expect(duelHasMove(dict, s, s.current)).toBe(true);
  });
});

const pick2 = (g: GameState) => (L: string) => {
  const k = g.deck.findIndex((t) => t.letter === L);
  if (k < 0) throw new Error("destede yok: " + L);
  return g.deck.splice(k, 1)[0];
};

describe("ilk açılış", () => {
  it("eli ilk açınca desteden taş gelmez; sonraki hamlede kullanılan kadar gelir", () => {
    // Eli açılmamış oyuncu: açma eşiği yok sayılmasın diye eşikli düello, eşik ölçümü için kelime değerleri yeterli
    let s = newDuel(["Sen", "Rakip"], [false, true], 33);
    const g = structuredClone(s);
    const p = g.players[g.current];
    const o = g.players[1 - g.current];
    g.deck.push(...p.rack, ...o.rack);
    const pick = (L: string) => {
      const k = g.deck.findIndex((t) => t.letter === L);
      if (k < 0) throw new Error("destede yok: " + L);
      return g.deck.splice(k, 1)[0];
    };
    // ZIRH (71) + ÖTE (49) = 120 ≥ 101
    p.rack = ["Z", "I", "R", "H", "Ö", "T", "E"].map(pick);
    while (p.rack.length < DUEL_HAND) p.rack.push(g.deck.shift()!);
    o.rack = g.deck.splice(0, DUEL_HAND);
    s = g;
    const deck0 = s.deck.length;
    const r = s.players[s.current].rack;
    const ids = (w: string) => { const used = new Set<number>(); return [...w].map((L) => { const t = r.find((x) => x.letter === L && !used.has(x.id))!; used.add(t.id); return t.id; }); };
    const me = s.current;
    s = duelOpen(dict, s, [{ tileIds: ids("ZIRH") }, { tileIds: ids("ÖTE") }]);
    expect(s.players[me].opened).toBe(true);
    expect(s.players[me].rack.length).toBe(DUEL_HAND - 7);
    expect(s.deck.length).toBe(deck0);
    expect(s.current).not.toBe(me);
    // Sonraki hamle: kelime açınca kullandığı kadar taş hemen gelir (ıstaka 14'e tamamlanmaz)
    s.current = me;
    s.players[me].rack.push(...["K", "A", "L"].map(pick2(s)));
    const before = s.players[me].rack.length;
    const deck1 = s.deck.length;
    const r2 = s.players[me].rack;
    const ids2 = (w: string) => { const used = new Set<number>(); return [...w].map((L) => { const t = r2.find((x) => x.letter === L && !used.has(x.id))!; used.add(t.id); return t.id; }); };
    s = duelOpen(dict, s, [{ tileIds: ids2("KAL") }]);
    expect(s.players[me].rack.length).toBe(before);
    expect(s.players[me].rack.length).toBeLessThan(DUEL_HAND);
    expect(s.deck.length).toBe(deck1 - 3);
  });
});
