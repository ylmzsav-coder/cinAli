// Kelime Düellosu (sürüm 2): 76 taşlık deste, 19 dağıtım (destede 38), önce çek, açılana taş gelmez, kalan taşlar düşülür.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Dictionary } from "../src/game/dictionary";
import { setGameLang } from "../src/game/lang";
import { DUEL_BOT_OPEN_TURN, DUEL_DEAL, DUEL_TILE_COUNTS_TR, createDuelTileSet, DUEL_OPEN_NEED, duelBotStep, duelEndTurn, duelDraw, duelDiscard, duelTake, duelExtend, duelOpen, duelPass, newDuel, duelHasMove } from "../src/game/duel";
import type { GameState } from "../src/game/engine";
import * as duelMod from "../src/game/duel";

setGameLang("tr");
const dict = Dictionary.fromText(readFileSync("public/dict/tr.txt", "utf-8"));
const TOTAL = 76;
const count = (s: GameState) => s.deck.length + s.players.reduce((n, p) => n + p.rack.length, 0) + s.table.reduce((n, w) => n + w.tiles.length, 0) + s.discards.reduce((n, d) => n + d.length, 0);

/** Sıradaki oyuncunun ıstakasına verilen harfleri desteden koyar (taş çekmiş sayılır). */
function withRack(s: GameState, letters: string[], size = DUEL_DEAL): GameState {
  const g = structuredClone(s);
  const p = g.players[g.current];
  // Bu testler eli açmış oyuncuyla oynanır (açma eşiği ayrı testte)
  for (const q of g.players) q.opened = true;
  g.deck.push(...p.rack);
  // Harf destede yoksa rakibin ıstakasından alınır (rakibe yerine desteden taş verilir)
  const o = g.players[1 - g.current];
  p.rack = letters.map((L) => {
    const k = g.deck.findIndex((t) => t.letter === L);
    if (k >= 0) return g.deck.splice(k, 1)[0];
    const j = o.rack.findIndex((t) => t.letter === L);
    if (j < 0) throw new Error("taş yok: " + L);
    const [t] = o.rack.splice(j, 1, g.deck.shift()!);
    return t;
  });
  while (p.rack.length < size) p.rack.push(g.deck.shift()!);
  g.drew = true;
  return g;
}

describe("Word 101", () => {
  it("düello destesi: 74 harf + 2 joker = 76, C var (2 taş); herkese 19, destede 38; ilk başlayan da taş çekerek başlar", () => {
    const set = createDuelTileSet();
    expect(set.length).toBe(TOTAL);
    expect(set.filter((t) => t.letter === null).length).toBe(2);
    expect(set.filter((t) => t.letter === "C").length).toBe(2);
    // Alfabe per'i ABCÇDEF için A–F harflerinden en az 2'şer taş
    for (const L of "ABCÇDEF") expect(set.filter((t) => t.letter === L).length, L).toBeGreaterThanOrEqual(2);
    for (const [L, n] of Object.entries(DUEL_TILE_COUNTS_TR)) expect(set.filter((t) => t.letter === L).length, L).toBe(n);
    expect(new Set(set.map((t) => t.id)).size).toBe(TOTAL);
    const s = newDuel(["A", "B"], [false, true], 5);
    expect(s.players.map((p) => p.rack.length)).toEqual([19, 19]);
    expect(s.deck.length).toBe(38);
    expect(count(s)).toBe(TOTAL);
    expect(s.duel).toBe(true);
    expect(s.duelV).toBe(2);
    // İlk başlayan da önce taş çeker: çekmeden taş atamaz
    expect(s.drew).toBe(false);
    expect(() => duelDiscard(s, s.players[s.current].rack[0].id)).toThrow("duelDrawFirst");
    const d = duelDraw(s);
    expect(d.players[d.current].rack.length).toBe(20);
    expect(d.deck.length).toBe(37);
    const t = duelDiscard(d, d.players[d.current].rack[0].id);
    expect(t.players.map((p) => p.rack.length)).toEqual([19, 19]);
    expect(t.drew).toBe(false);
  });

  it("Eli Aç: tek kelime yeter, puan haneye yazılır, yerine taş gelmez; sonra bir taş atılır", () => {
    let s = withRack(newDuel(["A", "B"], [false, true], 7), ["K", "A", "L"]);
    const me = s.current;
    const deck = s.deck.length;
    s = duelOpen(dict, s, [{ tileIds: s.players[me].rack.slice(0, 3).map((t) => t.id) }]);
    expect(s.players[me].points).toBe(14 + 1 + 15);
    expect(s.players[me].rack.length).toBe(DUEL_DEAL - 3);
    expect(s.deck.length).toBe(deck);
    expect(s.current).toBe(me);
    expect(() => duelEndTurn(s)).toThrow("duelDiscardFirst");
    s = duelDiscard(s, s.players[me].rack[0].id);
    expect(s.current).not.toBe(me);
    expect(s.players[me].rack.length).toBe(DUEL_DEAL - 4);
    expect(s.table.map((w) => w.owner)).toEqual([me]);
    expect(count(s)).toBe(TOTAL);
  });

  it("önce çek: taş çekmeden kelime açılmaz, işlenmez, taş atılmaz; destede taş varken pas yok", () => {
    let s = duelDraw(newDuel(["A", "B"], [false, true], 11));
    s = duelDiscard(s, s.players[s.current].rack[0].id);
    const me = s.current;
    const g = withRack(s, ["K", "A", "L"]);
    g.drew = false;
    expect(() => duelOpen(dict, g, [{ tileIds: g.players[me].rack.slice(0, 3).map((t) => t.id) }])).toThrow("duelDrawFirst");
    expect(() => duelDiscard(s, s.players[me].rack[0].id)).toThrow("duelDrawFirst");
    expect(() => duelPass(s)).toThrow("duelDrawFirst");
    const deck = s.deck.length;
    s = duelDraw(s);
    expect(s.players[me].rack.length).toBe(DUEL_DEAL + 1);
    expect(s.deck.length).toBe(deck - 1);
    expect(() => duelDraw(s)).toThrow();
    const out = s.players[me].rack[3].id;
    s = duelDiscard(s, out);
    expect(s.players[me].rack.length).toBe(DUEL_DEAL);
    expect(s.discards[me].map((t) => t.id)).toEqual([out]);
    expect(s.current).not.toBe(me);
    expect(count(s)).toBe(TOTAL);
  });

  it("rakibin attığı taş desteden çekmek yerine alınabilir; sonra taş atınca sıra geçer", () => {
    let s = newDuel(["A", "B"], [false, true], 21);
    const a = s.current;
    expect(() => duelTake(s)).toThrow();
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
    expect(count(s)).toBe(TOTAL);
  });

  it("deste bitince yerdeki taşlar bir kez karıştırılır; yine biterse oyun kazanansız biter (giriş iade)", () => {
    let s = newDuel(["A", "B"], [false, true], 13);
    // Deste bitti, yerde karıştırılacak taş var: sıra geçince yeni deste olur, oyun sürer
    const pile = s.deck.splice(0, 5);
    s = { ...s, deck: [], drew: false, discards: [pile, []] };
    s = duelPass(s);
    expect(s.phase).toBe("play");
    expect(s.reshuffles).toBe(1);
    expect(s.deck.length).toBe(4);
    expect(s.discards[0].length).toBe(1);
    // Deste yine bitti: ikinci kez karıştırılmaz, oyun biter
    s = { ...s, deck: [], drew: false };
    s = duelPass(s);
    expect(s.phase).toBe("gameOver");
    const r = s.lastResult!;
    expect(r.winner).toBeNull();
    expect(r.reason).toBe("deckEmpty");
    expect(r.scores).toEqual(r.rackPoints!.map((v) => -v));
  });

  it("bilgisayarlar oyunu bitirir; taş kaybolmaz; kazanan en çok puanlı (kalan taşlar düşülür)", () => {
    for (let seed = 1; seed <= 8; seed++) {
      let s = newDuel(["A", "B"], [true, true], seed * 17);
      let k = 0;
      while (s.phase !== "gameOver" && k++ < 3000) {
        s = duelBotStep(dict, s, seed % 2 ? "orta" : "zor");
        expect(count(s)).toBe(TOTAL);
      }
      expect(s.phase).toBe("gameOver");
      const r = s.lastResult!;
      const fin = s.players.map((p, i) => (p.points ?? 0) - r.rackPoints![i]);
      expect(r.scores).toEqual(fin);
      if (r.winner !== null) expect(fin[r.winner]).toBe(Math.max(...fin));
      else if (r.reason !== "deckEmpty") expect(fin[0]).toBe(fin[1]);
    }
  });

  it("işlek: rakibin kelimesine harf eklenir, değeri işleyene yazılır; yerine taş gelmez", () => {
    let s = withRack(newDuel(["A", "B"], [false, true], 11), ["K", "A", "L"]);
    const a = s.current;
    s = duelOpen(dict, s, [{ tileIds: s.players[a].rack.slice(0, 3).map((t) => t.id) }]); // KAL
    s = duelDiscard(s, s.players[a].rack[0].id);
    s = withRack(s, ["E", "M"]);
    const b = s.current;
    const before = s.players[b].points ?? 0;
    const add = s.players[b].rack.slice(0, 2).map((t) => t.id);
    s = duelExtend(dict, s, s.table[0].id, "end", { tileIds: add }); // KALEM
    expect(s.table[0].tiles.map((x) => x.letter).join("")).toBe("KALEM");
    expect(s.players[b].points).toBe(before + 6 + 16);
    expect(s.current).toBe(b);
    expect(s.players[b].rack.length).toBe(DUEL_DEAL - 2);
    s = duelDiscard(s, s.players[b].rack[0].id);
    expect(s.current).toBe(a);
    expect(s.passes).toBe(0);
    expect(count(s)).toBe(TOTAL);
  });

  it("iki harfli kelime geçerli (en az 2 harf); sözlükte olmayan kelime ve işlek reddedilir", () => {
    const s = withRack(newDuel(["A", "B"], [false, true], 9), ["E", "V"]);
    expect(s.minWord).toBeUndefined();
    // Eli açmış oyuncu iki harfli EV kelimesini yere koyabilir
    const ev = duelOpen(dict, s, [{ tileIds: s.players[s.current].rack.slice(0, 2).map((t) => t.id) }]);
    expect(ev.table.at(-1)!.tiles.map((x) => x.letter).join("")).toBe("EV");
    let t = withRack(newDuel(["A", "B"], [false, true], 13), ["K", "A", "L"]);
    t = duelOpen(dict, t, [{ tileIds: t.players[t.current].rack.slice(0, 3).map((x) => x.id) }]);
    t = withRack(t, ["F"]); // KALF yok
    expect(() => duelExtend(dict, t, t.table[0].id, "end", { tileIds: [t.players[t.current].rack[0].id] })).toThrow();
  });

  it("Masa 2: iki harfli kelime geçersiz (en az 3 harf); Masa 1'de geçerli", async () => {
    const { duelTable } = await import("../src/economy/tables");
    expect(duelTable(100)?.minWord).toBeUndefined();
    for (const e of [100, 1000, 10000]) expect(duelTable(e, true)?.minWord).toBe(3);
    const s = withRack(newDuel(["A", "B"], [false, true], 9, duelTable(100, true)?.minWord), ["E", "V"]);
    expect(s.minWord).toBe(3);
    expect(() => duelOpen(dict, s, [{ tileIds: s.players[s.current].rack.slice(0, 2).map((t) => t.id) }])).toThrow();
  });

  it("el açma: ilk açışta en az 101 puan; açmayan işlek yapamaz", () => {
    const s = newDuel(["A", "B"], [false, true], 17);
    expect(s.openNeed).toBe(DUEL_OPEN_NEED);
    const g = withRack(s, ["K", "A", "L"]);
    g.players.forEach((q) => (q.opened = false));
    expect(() => duelOpen(dict, g, [{ tileIds: g.players[g.current].rack.slice(0, 3).map((t) => t.id) }])).toThrow("duelOpenNeeds");
    const h = withRack(s, ["K", "A", "L"]);
    h.players.forEach((q, i) => (q.opened = i === h.current));
    let o = duelOpen(dict, h, [{ tileIds: h.players[h.current].rack.slice(0, 3).map((t) => t.id) }]);
    o = duelDiscard(o, o.players[o.current].rack[0].id);
    o = duelDraw(o);
    const r = o.players[o.current];
    expect(() => duelExtend(dict, o, o.table[0].id, "end", { tileIds: [r.rack[0].id] })).toThrow("mustOpenFirst");
  });

  it("ilk açılış: ZIRH + ÖTE (120) açılır, yerine taş gelmez", () => {
    const s = withRack(newDuel(["Sen", "Rakip"], [false, true], 33), ["Z", "I", "R", "H", "Ö", "T", "E"]);
    s.players.forEach((q) => (q.opened = false));
    const me = s.current;
    const deck0 = s.deck.length;
    const r = s.players[me].rack;
    const ids = (w: string) => { const used = new Set<number>(); return [...w].map((L) => { const t = r.find((x) => x.letter === L && !used.has(x.id))!; used.add(t.id); return t.id; }); };
    const o = duelOpen(dict, s, [{ tileIds: ids("ZIRH") }, { tileIds: ids("ÖTE") }]);
    expect(o.players[me].opened).toBe(true);
    expect(o.players[me].points).toBe(120);
    expect(o.players[me].rack.length).toBe(DUEL_DEAL - 7);
    expect(o.deck.length).toBe(deck0);
  });

  it("ıstakasını bitiren oyuncuyla oyun biter; rakibin kalan taşları düşülür", () => {
    let s = withRack(newDuel(["A", "B"], [false, true], 41), ["K", "A", "L"], 3);
    const me = s.current;
    s = duelOpen(dict, s, [{ tileIds: s.players[me].rack.map((t) => t.id) }]);
    expect(s.phase).toBe("gameOver");
    const r = s.lastResult!;
    expect(r.rackPoints![me]).toBe(0);
    expect(r.rackPoints![1 - me]).toBeGreaterThan(0);
    expect(r.winner).toBe(r.scores[me] > r.scores[1 - me] ? me : r.scores[me] < r.scores[1 - me] ? 1 - me : null);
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

  it("hamle süresi yok: uzun süre beklenen düello bitmez", () => {
    const s = newDuel(["A", "B"], [false, true], 19);
    expect(s.phase).toBe("play");
    expect("duelCheckTimeout" in duelMod).toBe(false);
  });
});

describe("düello bildirimleri", () => {
  it("rakip 2–8 dakika düşünür, sonra sıra oyuncuya geçmiş sayılır", async () => {
    const { duelThinkMs, duelMyTurn, duelOppReadyAt, duelsMyTurnCount } = await import("../src/duelNotify");
    const { newDuel } = await import("../src/game/duel");
    const s = newDuel(["Sen", "Rakip"], [false, true], 42);
    s.current = 1;
    s.turnAt = 1_000_000;
    const think = duelThinkMs(s);
    expect(think).toBeGreaterThanOrEqual(2 * 60_000);
    expect(think).toBeLessThanOrEqual(8 * 60_000);
    expect(duelMyTurn(s, s.turnAt + think - 1)).toBe(false);
    expect(duelMyTurn(s, s.turnAt + think)).toBe(true);
    expect(duelsMyTurnCount([{ state: s } as never], s.turnAt + think)).toBe(1);
    expect(duelOppReadyAt(s)).toBe(s.turnAt + think);
  });
});

describe("deste bitince", () => {
  it("hamlesi olmayan oyuncu Pas'a basar; deste karıştırılmış ve bitmişse oyun kazanansız biter", () => {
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
    g.drew = false;
    g.reshuffles = 1;
    s = g;
    expect(duelHasMove(dict, s, 0)).toBe(false);
    s = duelPass(s);
    expect(s.phase).toBe("gameOver");
    expect(s.lastResult?.reason).toBe("deckEmpty");
    expect(s.lastResult?.winner).toBeNull();
  });

  it("kelime kurabilen oyuncunun hamlesi var sayılır", () => {
    const s = withRack(newDuel(["Sen", "Rakip"], [false, true], 78), ["K", "A", "L"]);
    expect(duelHasMove(dict, s, s.current)).toBe(true);
  });
});

describe("Word 101: bilgisayarın attığı taş", () => {
  const mk = (s: string, opened = false) => ({ name: "b", rack: [...s].map((l, i) => ({ id: i, letter: l, color: "red" as const })), opened } as unknown as GameState["players"][number]);
  it("sesli harf (A, E) atmaz; sessiz harf atar", async () => {
    const { discardChoice, isVowel } = await import("../src/game/duel");
    for (const opened of [false, true]) for (const keep of [new Set<number>(), new Set([5])]) {
      const p = mk("AEBKTRZ", opened);
      const out = p.rack.find((t) => t.id === discardChoice(p, keep))!;
      expect(isVowel(out.letter!)).toBe(false);
    }
  });
  it("ıstakada sesli harf çoksa fazla sesliyi atabilir; aynı harften iki tane varsa birini atar", async () => {
    const { discardChoice } = await import("../src/game/duel");
    const p = mk("AAEEIOK", true);
    expect(["A", "E"]).toContain(p.rack.find((t) => t.id === discardChoice(p, new Set()))!.letter);
    const q = mk("AEKKTZ", true);
    expect(q.rack.find((t) => t.id === discardChoice(q, new Set()))!.letter).toBe("K");
  });
});

describe("Word 101 Masa 2: usta bilgisayar", () => {
  it("usta seviyede oyunu bitirir, taş kaybolmaz; Masa 2 masaları usta seviyededir", async () => {
    for (let seed = 1; seed <= 4; seed++) {
      let s = newDuel(["A", "B"], [true, true], seed * 23);
      let k = 0;
      while (s.phase !== "gameOver" && k++ < 3000) {
        s = duelBotStep(dict, s, "usta");
        expect(count(s)).toBe(TOTAL);
      }
      expect(s.phase).toBe("gameOver");
    }
    const { DUEL_TABLES } = await import("../src/economy/tables");
    const m2 = DUEL_TABLES.filter((t) => t.id.startsWith("w101b_"));
    expect(m2.length).toBeGreaterThan(0);
    expect(m2.map((t) => t.level)).toEqual(["zor", "usta", "usta"]); // Masa 2: 100'lük masa zor, 1000 ve 10000 usta
    expect(DUEL_TABLES.filter((t) => t.id.startsWith("w101_")).every((t) => t.level === "orta")).toBe(true);
  });
});
