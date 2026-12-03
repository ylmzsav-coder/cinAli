// Kelime Düellosu: dağıtım, Eli Aç (101 şartı yok, ıstaka 14'e tamamlanır), değiştir, pas ve oyun sonu.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Dictionary } from "../src/game/dictionary";
import { setGameLang } from "../src/game/lang";
import { DUEL_HAND, DUEL_STALL_PASSES, duelBotStep, duelExchange, duelOpen, duelPass, newDuel } from "../src/game/duel";
import type { GameState } from "../src/game/engine";

setGameLang("tr");
const dict = Dictionary.fromText(readFileSync("public/dict/tr.txt", "utf-8"));
const count = (s: GameState) => s.deck.length + s.players.reduce((n, p) => n + p.rack.length, 0) + s.table.reduce((n, w) => n + w.tiles.length, 0);

/** Sıradaki oyuncunun ıstakasına verilen harfleri desteden koyar. */
function withRack(s: GameState, letters: string[]): GameState {
  const g = structuredClone(s);
  const p = g.players[g.current];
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

  it("Eli Aç: 101 şartı yok, puan haneye yazılır, ıstaka 14'e tamamlanır, sıra geçer", () => {
    let s = withRack(newDuel(["A", "B"], [false, true], 7), ["E", "V"]);
    const me = s.current;
    const ids = s.players[me].rack.slice(0, 2).map((t) => t.id);
    s = duelOpen(dict, s, [{ tileIds: ids }]);
    expect(s.players[me].points).toBe(6 + 27);
    expect(s.players[me].rack.length).toBe(DUEL_HAND);
    expect(s.current).not.toBe(me);
    expect(s.table.map((w) => w.owner)).toEqual([me]);
    expect(count(s)).toBe(106);
  });

  it("sözlükte olmayan kelime açılmaz", () => {
    const s = withRack(newDuel(["A", "B"], [false, true], 9), ["Ğ", "J"]);
    const ids = s.players[s.current].rack.slice(0, 2).map((t) => t.id);
    expect(() => duelOpen(dict, s, [{ tileIds: ids }])).toThrow();
  });

  it("değiştir: taş sayısı korunur, sıra geçer", () => {
    let s = newDuel(["A", "B"], [false, true], 11);
    const me = s.current;
    const ids = s.players[me].rack.slice(0, 5).map((t) => t.id);
    s = duelExchange(s, ids);
    expect(s.players[me].rack.length).toBe(DUEL_HAND);
    expect(count(s)).toBe(106);
    expect(s.current).not.toBe(me);
  });

  it("arka arkaya pas/değiştir oyunu bitirir; en çok puan kazanır", () => {
    let s = newDuel(["A", "B"], [false, true], 13);
    for (let k = 0; k < DUEL_STALL_PASSES; k++) s = duelPass(s);
    expect(s.phase).toBe("gameOver");
    expect(s.lastResult?.winner).toBeNull(); // 0-0 berabere
  });

  it("bilgisayarlar oyunu bitirir; taş kaybolmaz; kazanan en çok puanlı", () => {
    for (let seed = 1; seed <= 8; seed++) {
      let s = newDuel(["A", "B"], [true, true], seed * 17);
      let k = 0;
      while (s.phase !== "gameOver" && k++ < 400) {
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
});
