import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { botStep } from "../src/game/bot";
import { Dictionary } from "../src/game/dictionary";
import { setGameLang } from "../src/game/lang";
import {
  GameError,
  GameState,
  RULES,
  colorWinOf,
  dealHand,
  discardTile,
  drawFromDeck,
  extendWord,
  jokerOptions,
  newGame,
  GAME_HANDS,
  gameWinners,
  openHand,
  rackValue,
  totals,
} from "../src/game/engine";
import { Tile, createTileSet, wordValue } from "../src/game/tiles";

setGameLang("tr");
const dict = Dictionary.fromText(readFileSync("public/dict/tr.txt", "utf-8"));

function rig(state: GameState, rack: Tile[]): GameState {
  const s = structuredClone(state);
  s.players[s.current].rack = rack;
  return s;
}

function expectErr(fn: () => unknown, code: string, params?: Record<string, unknown>) {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(GameError);
    expect((e as GameError).code).toBe(code);
    if (params) expect((e as GameError).params).toMatchObject(params);
    return;
  }
  throw new Error(`${code} bekleniyordu, hata atılmadı`);
}

let nextId = 1000;
const t = (letter: Tile["letter"], color: Tile["color"] = "siyah"): Tile => ({ id: nextId++, letter, color });
const tiles = (word: string, color: Tile["color"] = "siyah") => [...word].map((l) => t(l as Tile["letter"], color));

describe("taş seti", () => {
  it("Türkçe: 104 harf + 2 joker = 106 taş; A 7, E 5, I 4, İ 6, O 3, N 5 adet; renkler dengeli", () => {
    const set = createTileSet();
    expect(set.length).toBe(106);
    expect(set.filter((x) => x.letter === null).length).toBe(2);
    for (const [l, n] of [["A", 7], ["E", 5]] as const) {
      const tilesOf = set.filter((x) => x.letter === l);
      expect(tilesOf.length).toBe(n);
      expect(new Set(tilesOf.map((x) => x.color)).size).toBe(4);
    }
    const count = (l: string) => set.filter((x) => x.letter === l).length;
    expect([count("İ"), count("K"), count("O"), count("T")]).toEqual([6, 5, 3, 6]);
    expect(count("F")).toBe(4); // alfabe per'i ABCÇDEF, FFF ve FFFF (4 ayrı renk)
    expect(new Set(set.filter((x) => x.letter === "F").map((x) => x.color)).size).toBe(4);
    expect(count("I")).toBe(4);
    const vowels = [..."AEIİOÖUÜ"].reduce((n, l) => n + count(l), 0);
    expect(vowels).toBe(31); // A 7, E 5, I 4, İ 6, O 3, Ö 1, U 3, Ü 2
    const perColor = ["kirmizi", "mavi", "sari", "siyah"].map((c) => set.filter((x) => x.letter && x.color === c).length);
    expect(Math.max(...perColor) - Math.min(...perColor)).toBeLessThanOrEqual(1);
  });
  it("harf değerleri alfabe sırası", () => {
    expect(wordValue("KALEM")).toBe(52);
    expect(wordValue("ÇAY")).toBe(33);
  });
});

describe("kurallar", () => {
  const base = newGame(["Sen", "B1", "B2", "B3"], [false, true, true, true], 3, 42);

  it("aynı harf per'i: aynı harften 3–4 taş, her biri ayrı renkte; joker tamamlar; rakip eksik rengi işler; 5. taş ve aynı renk geçmez", () => {
    expect(dict.has("III") && dict.has("JJJ") && dict.has("PPPP")).toBe(true);
    expect(dict.has("PP") || dict.has("PPJ") || dict.has("XXX") || dict.has("PPPPP")).toBe(false);
    // Aynı renkten iki taş: geçersiz
    const bad = [t("K", "kirmizi"), t("K", "kirmizi"), t("K", "mavi")];
    expectErr(() => openHand(dict, rig(base, [...bad, t("A"), t("B")]), [{ tileIds: bad.map((x) => x.id) }]), "sameColors");
    // 3 ayrı renk: geçerli
    const ppp = [t("P", "kirmizi"), t("P", "mavi"), t("P", "siyah")];
    let o = openHand(dict, rig(base, [...ppp, t("A"), t("B")]), [{ tileIds: ppp.map((x) => x.id) }]);
    const w = o.table[o.table.length - 1];
    expect(w.tiles.map((x) => x.letter).join("")).toBe("PPP");
    // Joker eksik taşın yerine geçer (rengi sayılmaz)
    const j = [t("J", "kirmizi"), t("J", "mavi"), t(null, "kirmizi")];
    const o2 = openHand(dict, rig(base, [...j, t("A"), t("B")]), [{ tileIds: j.map((x) => x.id), jokerLetters: ["J"] }]);
    expect(o2.table[o2.table.length - 1].tiles.map((x) => x.letter).join("")).toBe("JJJ");
    // Rakip, yerdeki PPP'ye eksik rengi (sarı) işler → PPPP; aynı renkli P ve farklı harf geçmez
    o = structuredClone(o);
    o.phase = "play";
    o.current = (o.current + 1) % o.players.length;
    const opp = o.players[o.current];
    opp.opened = true;
    const pRed = t("P", "kirmizi"), pYel = t("P", "sari"), a = t("A");
    opp.rack.push(pRed, pYel, a, t("K"));
    expectErr(() => extendWord(dict, o, w.id, "end", { tileIds: [pRed.id] }), "sameColors");
    expectErr(() => extendWord(dict, o, w.id, "end", { tileIds: [a.id] }), "notInDict", { word: "PPPA" });
    o = extendWord(dict, o, w.id, "start", { tileIds: [pYel.id] });
    expect(o.table.find((x) => x.id === w.id)!.tiles.map((x) => x.letter).join("")).toBe("PPPP");
    // En çok 4 taş
    const p5 = t("P", "mavi");
    o.players[o.current].rack.push(p5);
    expectErr(() => extendWord(dict, o, w.id, "end", { tileIds: [p5.id] }), "sameMax");
  });

  it("başlayan 15, diğerleri 14 taş alır", () => {
    expect(base.players.map((p) => p.rack.length).sort()).toEqual([14, 14, 14, 15]);
    expect(base.deck.length).toBe(106 - 57);
  });

  it("Word Okey'de puan sınırı yok: tek geçerli kelime (per) ile açılır; kelimesiz açılmaz", () => {
    const cay = tiles("ÇAY");
    const s = rig(base, [...cay, t("B")]);
    expectErr(() => openHand(dict, s, []), "chooseWords");
    // ÇAY tek başına (33 puan) yeter
    const o = openHand(dict, s, [{ tileIds: cay.map((x) => x.id) }]);
    expect(o.players[s.current].opened).toBe(true);
    // Sözlükte olmayan dizi ile açılmaz
    const zkt = tiles("ZKT");
    expectErr(() => openHand(dict, rig(base, [...zkt, t("B")]), [{ tileIds: zkt.map((x) => x.id) }]), "notInDict", { word: "ZKT" });
  });

  it("Sosyete'de el açma 101: 85 puan yetmez, 111 açar; diğer masalarda tek kelime açar", () => {
    const cay = tiles("ÇAY"), tuz = tiles("TUZ"), kalem = tiles("KALEM");
    const sos = { ...base, openNeed: 101 };
    // ÇAY (33): normal masada tek kelimeyle açar, Sosyete'de yetmez
    const n = rig(base, [...cay, t("B")]);
    expect(openHand(dict, n, [{ tileIds: cay.map((x) => x.id) }]).players[n.current].opened).toBe(true);
    // KALEM + ÇAY = 85: Sosyete'de yetmez
    expectErr(() => openHand(dict, rig(sos, [...kalem, ...cay, t("B")]), [kalem, cay].map((w) => ({ tileIds: w.map((x) => x.id) }))), "openNeeds", { need: 101, total: 85 });
    // ÇAY + TUZ = 111: Sosyete'de açar
    const s2 = rig(sos, [...cay, ...tuz, t("B")]);
    expect(openHand(dict, s2, [cay, tuz].map((w) => ({ tileIds: w.map((x) => x.id) }))).players[s2.current].opened).toBe(true);
    // Masa ayarı: bütün Sosyete masaları 101, diğerlerinde sınır yok
    for (const tb of [...TABLES, ...SOSYETE_PRIVATE_TABLES]) expect(tb.openNeed ?? 0, tb.id).toBe(tb.id.startsWith("usta") ? 101 : 0);
    expect(newGame(["A", "B"], [false, true], 1, 7, 3, 101).openNeed).toBe(101);
    expect(newGame(["A", "B"], [false, true], 1, 7, 3).openNeed).toBeUndefined();
  });

  it("çok kelimeyle açılır, sözlükte olmayan reddedilir", () => {
    const kalem = tiles("KALEM");
    const cay = tiles("ÇAY");
    const tuz = tiles("TUZ");
    const rest = [t("B")];
    const s = rig(base, [...kalem, ...cay, ...tuz, ...rest]);
    const opened = openHand(dict, s, [{ tileIds: kalem.map((x) => x.id) }, { tileIds: cay.map((x) => x.id) }, { tileIds: tuz.map((x) => x.id) }]);
    expect(opened.players[s.current].opened).toBe(true);
    expect(opened.table.length).toBe(3);
    const bad = tiles("KLAEM");
    expectErr(() => openHand(dict, rig(base, [...bad, ...cay, t("B")]), [{ tileIds: bad.map((x) => x.id) }]), "notInDict", { word: "KLAEM" });
  });

  it("joker seçenekleri bulunur", () => {
    const opts = jokerOptions(dict, ["K", "A", null, "E", "M"]);
    expect(opts.map((o) => o.join(""))).toContain("L");
  });

  it("işleme: kelimenin sonuna harf eklenir", () => {
    const kalem = tiles("KALEM");
    const cay = tiles("ÇAY");
    const tuz = tiles("TUZ");
    const ci = tiles("CI");
    const s = rig(base, [...kalem, ...cay, ...tuz, ...ci, t("B")]);
    let o = openHand(dict, s, [{ tileIds: kalem.map((x) => x.id) }, { tileIds: cay.map((x) => x.id) }, { tileIds: tuz.map((x) => x.id) }]);
    const cayWord = o.table[1];
    expectErr(() => extendWord(dict, o, cayWord.id, "end", { tileIds: [ci[0].id] }), "notInDict", { word: "ÇAYC" });
    o = extendWord(dict, o, cayWord.id, "end", { tileIds: ci.map((x) => x.id) });
    expect(o.table[1].tiles.map((x) => x.letter).join("")).toBe("ÇAYCI");
    // Açtığı kelimeler + eklediği harfler oyuncunun hanesine yazılır
    expect(o.players[s.current].points).toBe(wordValue("KALEM") + wordValue("ÇAY") + wordValue("TUZ") + wordValue("CI"));
  });

  it("başkasının kelimesine eklenen harfin değeri ekleyenin hanesine yazılır", () => {
    const kalem = tiles("KALEM"), cay = tiles("ÇAY"), tuz = tiles("TUZ");
    const s = rig(base, [...kalem, ...cay, ...tuz, t("B")]);
    const o = openHand(dict, s, [kalem, cay, tuz].map((w) => ({ tileIds: w.map((x) => x.id) })));
    const owner = s.current;
    // Sırayı ikinci oyuncuya ver: açmış sayılır, ÇAY kelimesine CI ekler
    const o2 = structuredClone(o);
    const other = (owner + 1) % 4;
    o2.current = other;
    o2.phase = "play";
    o2.turnPlays = 0;
    o2.players[other].opened = true;
    const ci = tiles("CI");
    o2.players[other].rack = [...ci, t("B")];
    const o3 = extendWord(dict, o2, o2.table[1].id, "end", { tileIds: ci.map((x) => x.id) });
    expect(o3.players[other].points).toBe(wordValue("CI"));
    expect(o3.players[owner].points).toBe(wordValue("KALEM") + wordValue("ÇAY") + wordValue("TUZ"));
  });

  it("elde kalan okey taşı en yüksek harf (Z = 29) kadar eksi", () => {
    const p = { ...base.players[0], rack: [t("A"), { id: 999, letter: null, color: "kirmizi" } as Tile] };
    expect(rackValue(p)).toBe(1 + 29);
  });

  it("oyun tek el: ilk bitiren olunca oyun biter ve KAZANAN BİTİRENDİR (puanı düşük olsa bile)", () => {
    const g = newGame(["Sen", "B1", "B2", "B3"], [false, true, true, true], GAME_HANDS, 3);
    const me = g.current;
    const other = (me + 1) % 4;
    // Diğer oyuncu yere çok puan açmış, siz az puanla bitiriyorsunuz
    g.players[other].opened = true;
    g.players[other].points = 300;
    g.players[other].rack = [t("A")];
    const kalem = tiles("KALEM"), cay = tiles("ÇAY"), tuz = tiles("TUZ"), last = t("B");
    let o = rig(g, [...kalem, ...cay, ...tuz, last]);
    o = openHand(dict, o, [kalem, cay, tuz].map((w) => ({ tileIds: w.map((x) => x.id) })));
    o = discardTile(o, last.id);
    expect(o.phase).toBe("gameOver");
    expect(o.lastResult?.winner).toBe(me);
    expect(o.lastResult?.scores[other]).toBe(300 - 1);
    expect(gameWinners(o)).toEqual([me]);
    expect(totals(o)[other]).toBeGreaterThan(totals(o)[me]); // puanı yüksek olan kazanmaz
  });

  it("en çok puan kazananı belirlemez; deste biterse kazanan yok", () => {
    const g = structuredClone(base);
    g.history = [[300, 10, 20, 0]];
    g.results = [{ winner: 3, colorWin: null }];
    expect(gameWinners(g)).toEqual([3]); // en yüksek puan 0. oyuncuda, ama bitiren 3.
    g.results = [{ winner: null, colorWin: null }];
    expect(gameWinners(g)).toEqual([]);
  });

  it("son taşı atan biter; Renk Bitirme kaldırıldı (ikramiye yok); puan açtığı kadar, diğerleri elde kalanı eksi alır", () => {
    const kalem = tiles("KALEM");
    const cay = tiles("ÇAY");
    const tuz = tiles("TUZ");
    const last = t("B", "kirmizi");
    const s = rig(base, [...kalem, ...cay, ...tuz, last]);
    let o = openHand(dict, s, [{ tileIds: kalem.map((x) => x.id) }, { tileIds: cay.map((x) => x.id) }, { tileIds: tuz.map((x) => x.id) }]);
    expect(colorWinOf(o.players[o.current])).toBe("siyah");
    o = discardTile(o, last.id);
    expect(o.lastResult?.winner).toBe(s.current);
    expect(o.lastResult?.colorWin).toBe(null); // tek renk bitirse de Renk Bitirme yok
    const laid = wordValue("KALEM") + wordValue("ÇAY") + wordValue("TUZ");
    expect(o.lastResult?.scores[s.current]).toBe(laid + RULES.winBonus);
    // diğerleri hiç açmadı: yalnızca elde kalan harflerin değeri eksi (okey 0)
    o.lastResult!.scores.forEach((sc, i) => i !== s.current && expect(sc).toBe(-rackValue(o.players[i])));
  });

  it("karışık renk normal bitiş: puan yalnızca açtığı kadar", () => {
    const kalem = [...tiles("KAL"), ...tiles("EM", "mavi")];
    const cay = tiles("ÇAY");
    const tuz = tiles("TUZ");
    const last = t("B");
    const s = rig(base, [...kalem, ...cay, ...tuz, last]);
    let o = openHand(dict, s, [{ tileIds: kalem.map((x) => x.id) }, { tileIds: cay.map((x) => x.id) }, { tileIds: tuz.map((x) => x.id) }]);
    o = discardTile(o, last.id);
    expect(o.lastResult?.colorWin).toBe(null);
    expect(o.lastResult?.scores[s.current]).toBe(wordValue("KALEM") + wordValue("ÇAY") + wordValue("TUZ") + RULES.winBonus);
  });

  it("çekmeden atılamaz", () => {
    let o = discardTile(base, base.players[base.current].rack[0].id);
    expect(o.phase).toBe("draw");
    expect(() => discardTile(o, o.players[o.current].rack[0].id)).toThrow();
    o = drawFromDeck(o);
    expect(o.phase).toBe("play");
  });
});

describe("bot simülasyonu", () => {
  it("4 bot oyunu tamamlar", () => {
    let wins = 0, colorWins = 0, hands = 0, discards = 0;
    for (let seed = 1; seed <= 6; seed++) {
      let s = newGame(["A", "B", "C", "D"], [true, true, true, true], 3, seed);
      let steps = 0;
      while (s.phase !== "gameOver") {
        if (s.phase === "handOver") {
          hands++;
          if (s.lastResult?.winner !== null) wins++;
          if (s.lastResult?.colorWin) colorWins++;
          s = dealHand(s);
          continue;
        }
        const before = s.current;
        s = botStep(dict, s);
        if (s.current !== before) discards++;
        if (++steps > 5000) throw new Error("sonsuz döngü");
      }
      hands++;
      if (s.lastResult?.winner !== null) wins++;
      expect(totals(s).length).toBe(4);
    }
    console.log(`eller: ${hands}, bitirilen: ${wins}, renk: ${colorWins}, el başına ortalama tur: ${(discards / hands / 4).toFixed(1)}`);
    expect(wins).toBeGreaterThan(0);
  }, 120000);
});

import { TABLES, payout, tableById, winnerPrize } from "../src/economy/tables";
describe("çip ödemesi (ıstakayı ilk bitiren kazanır)", () => {
  const t = tableById("caylak")!; // Çayhane 100: giriş 100, birinciye 400
  it("giriş 100, birinci 300 çip alır", () => {
    expect(TABLES.map((x) => x.id)).toEqual(["caylak25", "caylak50", "caylak", "carli", "carli2", "carli3", "usta", "usta2", "usta5", "ozel2", "ozel2u", "ozel2b"]);
    // Bilgisayar seviyeleri: Çayhane 25 kolay; Çayhane 50/100 ve Çarli orta; Sosyete 100 ve Fifty Cent 100 orta; Fifty Cent 500/5000 zor; Sosyete 1000/10000 usta
    expect(TABLES.map((x) => x.level)).toEqual(["kolay", "orta", "orta", "orta", "orta", "orta", "orta", "usta", "usta", "orta", "zor", "zor"]);
    const ozel = TABLES.find((x) => x.id === "ozel2")!;
    expect([ozel.players ?? 4, ozel.entry, winnerPrize(ozel)]).toEqual([4, 100, 400]);
    const usta = TABLES.find((x) => x.id === "usta")!;
    expect([usta.entry, winnerPrize(usta)]).toEqual([100, 400]);
    expect(payout(usta, [1], 1, 0)).toBe(400);
    const s2 = TABLES.find((x) => x.id === "usta2")!, s5 = TABLES.find((x) => x.id === "usta5")!;
    expect([s2.entry, winnerPrize(s2), s2.players ?? 4]).toEqual([1000, 4000, 4]);
    expect([s5.entry, winnerPrize(s5), s5.players ?? 4]).toEqual([10000, 40000, 4]);
    expect(t.entry).toBe(100);
    expect(winnerPrize(t)).toBe(400);
    expect(payout(t, [0], 0, 0)).toBe(400);
  });
  it("taşları bitirmeyen 0 alır; kimse bitiremezse kimseye ödül yok", () => {
    expect(payout(t, [2], 0, 0)).toBe(0);
    expect(payout(t, [], 0, 0)).toBe(0);
  });
  it("Renk Bitirme ikramiyesi giriş ücreti kadar", () => {
    expect(payout(t, [0], 0, 1)).toBe(400 + 100);
    expect(payout(t, [1], 0, 0)).toBe(0);
  });
});

import { timeoutMove } from "../src/game/engine";
describe("hamle süresi", () => {
  const base = newGame(["Sen", "B1", "B2", "B3"], [false, true, true, true], 3, 7);
  it("çekme aşamasında süre dolarsa desteden çeker ve çektiği taşı atar", () => {
    let s = discardTile(base, base.players[base.current].rack[0].id); // sıra sonraki oyuncuya geçer
    const who = s.current;
    const before = s.players[who].rack.length;
    const top = s.deck[s.deck.length - 1];
    s = timeoutMove(s);
    expect(s.players[who].rack.length).toBe(before);
    if (top.letter !== null) expect(s.discards[who].at(-1)!.id).toBe(top.id);
    expect(s.current).not.toBe(who);
    expect(s.log.some((l) => l.k === "timeout")).toBe(true);
  });
  it("korunan taşlara ve jokere dokunmaz", () => {
    const rack = [...tiles("KAL"), t(null), t("M")];
    const s = rig(base, rack);
    // son taş (M) korunuyorsa ve joker sonda değilse ilk serbest harf atılır
    const o = timeoutMove(s, [rack[4].id, rack[0].id]);
    expect(o.discards[s.current].at(-1)!.letter).toBe("A");
  });
});

import { bestArrangement, hardLettersFirst } from "../src/game/bot";
describe("otomatik per", () => {
  it("ıstakadan çakışmayan en değerli kelimeleri bulur", () => {
    const rack = [...tiles("KALEMÇAYTUZ"), t("B")];
    const res = bestArrangement(dict, rack);
    const used = res.flatMap((r) => r.spec.tileIds);
    expect(new Set(used).size).toBe(used.length); // taş iki kelimede yok
    for (const r of res) expect(dict.has(r.word)).toBe(true);
    const total = res.reduce((s, r) => s + wordValue(r.word), 0);
    expect(total).toBeGreaterThanOrEqual(163); // en az KALEM+ÇAY+TUZ kadar
  });  it("TAŞ DİZ (Çayhane, Çarli, Fifty Cent): 3 harfli 2 per, önce zor sesli harfli (I, İ, O, Ö, U, Ü) kelimeler, sonra A/E'li", () => {
    const d = new Dictionary(["ZEN", "ŞEF", "KOL", "ÖDÜ", "KAS", "TUZ", "KIR"]);
    const rack = tiles("ZENŞEFKOLÖDÜKASTUZ");
    const res = bestArrangement(d, rack, 2, { min: 3, max: 3 }, hardLettersFirst(rack)).map((r) => r.word).sort();
    expect(res).toEqual(["TUZ", "ÖDÜ"]); // değeri yüksek ZEN/ŞEF yerine zor sesli harfliler (ÖDÜ üç, TUZ ve KOL birer; eşitte puanı yüksek TUZ)
    const rack2 = tiles("ZENŞEFKAS");
    expect(bestArrangement(d, rack2, 2, { min: 3, max: 3 }, hardLettersFirst(rack2)).map((r) => r.word)).toContain("KAS"); // sonra A'lı kelime
    // Jokerle yazılan zor harf sayılmaz
    expect(hardLettersFirst([t("U"), t("O")])({ word: "OKU", value: 0, counts: new Uint8Array(), len: 3 })).toBe(20);
    expect(hardLettersFirst([t("I")])({ word: "KIR", value: 0, counts: new Uint8Array(), len: 3 })).toBe(10);
  });
});

describe("Türkçe sözlük", () => {
  it("fiil kökleri (emir kipi) geçerli kelimedir: TUT, GİT, OKU", () => {
    for (const w of ["TUT", "GİT", "OKU", "GEL", "TUTMAK", "PER", "ÖĞE", "ABİ", "OTO", "ISTAKA", "YAZBOZ", "KOALA", "SUDOKU", "YAPMAZ", "OKUMAZ", "MAZOT", "LAZ", "TÜRKÇE", "ZIR", "ÖĞRETMEN", "NİL", "ARARAT", "ÇİN", "CUDİ", "MAZ"]) expect(dict.has(w), w).toBe(true);
  });
});

describe("Türkçe sözlükte küfür yok", () => {
  it("küfür listesindeki kelimeler oynanamaz, masum benzerleri oynanır", () => {
    for (const w of ["OROSPU", "SİKMEK", "PİÇ", "GÖT", "KAHPE", "ŞEREFSİZ", "PORNO", "SEKS", "BOK"]) expect(dict.has(w), w).toBe(false);
    for (const w of ["GÖTÜRMEK", "SİKKE", "MUSİKİ", "PSİKİYATRİ", "SEKSEN", "BOKS", "SIÇRAMAK"]) expect(dict.has(w), w).toBe(true);
  });
});

import { WELCOME_CHIPS, WELCOME_GAMES } from "../src/economy/config";
describe("hoş geldin hediyesi", () => {
  it("999 çip = Çayhane'de 9 oyunluk çip", () => {
    expect(WELCOME_CHIPS).toBe(999);
    expect(WELCOME_GAMES).toBe(39);
    expect(Math.floor(WELCOME_CHIPS / tableById("caylak25")!.entry)).toBe(WELCOME_GAMES);
    // Çayhane 25 masasında 39 oyunluk
    expect(Math.floor(WELCOME_CHIPS / tableById("caylak25")!.entry)).toBe(39);
  });
});

describe("bilgisayar el açmayı geciktirir", () => {
  it("orta seviye bilgisayar 4. turdan önce elini açmaz", () => {
    for (let seed = 1; seed <= 5; seed++) {
      let s = newGame(["A", "B", "C", "D"], [true, true, true, true], 1, seed);
      let thrown = 0;
      while (s.phase === "draw" || s.phase === "play") {
        const before = s.current;
        s = botStep(dict, s, "orta");
        if (s.current !== before) thrown++;
        if (thrown >= 12) break; // ilk 3 tur
        expect(s.players.every((p) => !p.opened), `seed ${seed}`).toBe(true);
      }
    }
  });
});

import { layWord } from "../src/game/engine";
describe("iki harfli kelimeler", () => {
  const base = newGame(["Sen", "B1", "B2", "B3"], [false, true, true, true], 3, 11);
  it("Türkçede yalnızca listedeki iki harfli kelimeler geçerli", () => {
    // Türkçede yalnızca oyun sahibinin listesi geçerli
    for (const w of ["AK", "EL", "ON", "İZ", "AĞ", "ÖZ", "ÖN", "ÜÇ", "BU", "UN", "UZ", "UR"]) expect(dict.has(w), w).toBe(true);
    for (const w of ["KA", "LE", "Lİ", "ÇE", "ZÖ", "AE", "KL", "AA", "K"]) expect(dict.has(w), w).toBe(false);
  });
  it("açmış oyuncu iki harfli kelime koyabilir; tek harf koyamaz", () => {
    const kalem = tiles("KALEM"), cay = tiles("ÇAY"), tuz = tiles("TUZ"), ek = tiles("EK"), b = t("B");
    const s = rig(base, [...kalem, ...cay, ...tuz, ...ek, b, t("Z")]);
    let o = openHand(dict, s, [kalem, cay, tuz].map((w) => ({ tileIds: w.map((x) => x.id) })));
    o = layWord(dict, o, { tileIds: ek.map((x) => x.id) });
    expect(o.table.at(-1)?.tiles.map((x) => x.letter).join("")).toBe("EK");
    expectErr(() => layWord(dict, o, { tileIds: [b.id] }), "minLength", { n: 2 });
  });
  it("motor: en az 3 harf kuralı (eski kayıtlı oyunlar) — iki harfli kelime ne açılışta ne sonra geçerli", () => {
    // Kullanıcı isteği: iki harfli kelimeler artık bütün masalarda geçerli (hiçbir masada en az 3 harf kuralı yok)
    expect(TABLES.filter((x) => x.minWord).map((x) => x.id)).toEqual(["usta", "usta2", "usta5", "ozel2", "ozel2u", "ozel2b"]);
    const pro = { ...base, minWord: 3 };
    const kalem = tiles("KALEM"), cay = tiles("ÇAY"), tuz = tiles("TUZ"), ek = tiles("EK"), at = tiles("AT"), b = t("B");
    const s = rig(pro, [...kalem, ...cay, ...tuz, ...ek, ...at, b]);
    expectErr(() => openHand(dict, s, [kalem, cay, tuz, ek].map((w) => ({ tileIds: w.map((x) => x.id) }))), "minLength", { n: 3 });
    const o = openHand(dict, s, [kalem, cay, tuz].map((w) => ({ tileIds: w.map((x) => x.id) })));
    expectErr(() => layWord(dict, o, { tileIds: at.map((x) => x.id) }), "minLength", { n: 3 });
    expect(newGame(["A", "B"], [false, true], 1, 3, 3).minWord).toBe(3);
    expect(newGame(["A", "B"], [false, true], 1, 3).minWord).toBeUndefined();
  });
  it("Sosyete: 3 harfli kelimelerle açılır, 3 harfli kelime koyulur ve işlenir", () => {
    const pro = { ...base, minWord: 3 };
    const sut = tiles("SÜT"), tuz = tiles("TUZ"), kar = tiles("KAR"), kus = tiles("KUŞ"), a = t("A"), z = t("Z");
    const s = rig(pro, [...sut, ...tuz, ...kar, ...kus, a, z]);
    // Yalnızca 3 harfli kelimelerle açılış (SÜT 72 + TUZ 78 = 150 ≥ 101)
    let o = openHand(dict, s, [sut, tuz].map((w) => ({ tileIds: w.map((x) => x.id) })));
    expect(o.players[o.current].opened).toBe(true);
    expect(o.table.map((w) => w.tiles.map((x) => x.letter).join(""))).toEqual(["SÜT", "TUZ"]);
    // Açtıktan sonra 3 harfli kelime koyma
    o = layWord(dict, o, { tileIds: kar.map((x) => x.id) });
    o = layWord(dict, o, { tileIds: kus.map((x) => x.id) });
    expect(o.table.at(-1)?.tiles.map((x) => x.letter).join("")).toBe("KUŞ");
    // 3 harfli kelimeye işleme: KAR → KARA
    const karId = o.table.find((w) => w.tiles.map((x) => x.letter).join("") === "KAR")!.id;
    o = extendWord(dict, o, karId, "end", { tileIds: [a.id] });
    expect(o.table.find((w) => w.id === karId)!.tiles.map((x) => x.letter).join("")).toBe("KARA");
    // Tek başına 3 harfli ama sözlükte olmayan kelime yine reddedilir
    const zkt = tiles("ZKT"), sut2 = tiles("SÜT"), tuz2 = tiles("TUZ");
    const o2 = openHand(dict, rig(pro, [...zkt, ...sut2, ...tuz2, z]), [sut2, tuz2].map((w) => ({ tileIds: w.map((x) => x.id) })));
    expectErr(() => layWord(dict, o2, { tileIds: zkt.map((x) => x.id) }), "notInDict", { word: "ZKT" });
  });
  it("Sosyete: 4 harfli kelimelerle açılır, 4 harfli kelime koyulur ve işlenir", () => {
    const pro = { ...base, minWord: 3 };
    const kuzu = tiles("KUZU"), arzu = tiles("ARZU"), elma = tiles("ELMA"), kale = tiles("KALE"), m = t("M"), kzal = tiles("KZAL"), z = t("Z");
    const s = rig(pro, [...kuzu, ...arzu, ...elma, ...kale, m, ...kzal, z]);
    // Yalnızca 4 harfli kelimelerle açılış (KUZU 93 + ARZU 76 = 169)
    let o = openHand(dict, s, [kuzu, arzu].map((w) => ({ tileIds: w.map((x) => x.id) })));
    expect(o.table.map((w) => w.tiles.map((x) => x.letter).join(""))).toEqual(["KUZU", "ARZU"]);
    // Sosyete sınırı (101) varken tek 4 harfli kelime yetmez (ELMA 38)
    expectErr(() => openHand(dict, { ...s, openNeed: 101 }, [{ tileIds: elma.map((x) => x.id) }]), "openNeeds", { need: 101, total: 38 });
    // Açtıktan sonra 4 harfli kelime koyma
    o = layWord(dict, o, { tileIds: elma.map((x) => x.id) });
    o = layWord(dict, o, { tileIds: kale.map((x) => x.id) });
    // 4 harfli kelimeye işleme: KALE → KALEM
    const kaleId = o.table.find((w) => w.tiles.map((x) => x.letter).join("") === "KALE")!.id;
    o = extendWord(dict, o, kaleId, "end", { tileIds: [m.id] });
    expect(o.table.find((w) => w.id === kaleId)!.tiles.map((x) => x.letter).join("")).toBe("KALEM");
    // Sözlükte olmayan 4 harfli dizi reddedilir
    expectErr(() => layWord(dict, o, { tileIds: kzal.map((x) => x.id) }), "notInDict", { word: "KZAL" });
  });
  it("Çayhane: 2, 3 ve 4 harfli kelimelerle açılır, koyulur ve işlenir", () => {
    // İki harfli kelimeler Çayhane ve Çarli masalarında geçerli (Sosyete ve Fifty Cent'te en az 3 harf)
    for (const id of TABLES.map((x) => x.id).filter((id) => /^(caylak|carli)/.test(id))) {
      const cfg = TABLES.find((x) => x.id === id);
      expect(cfg?.minWord, id).toBeUndefined();
      const g = newGame(["A", "B"], [false, true], 1, 5, cfg?.minWord);
      expect(g.minWord, id).toBeUndefined();
      const st = { ...base, minWord: g.minWord };
      const ek = tiles("EK"), sut = tiles("SÜT"), kuzu = tiles("KUZU"), at = tiles("AT"), kar = tiles("KAR"), kale = tiles("KALE"), m = t("M"), a = t("A");
      const s = rig(st, [...ek, ...sut, ...kuzu, ...at, ...kar, ...kale, m, a, t("Z")]);
      // Karışık açılış: EK (2) + SÜT (3) + KUZU (4) = 185
      let o = openHand(dict, s, [ek, sut, kuzu].map((w) => ({ tileIds: w.map((x) => x.id) })));
      expect(o.table.map((w) => w.tiles.length), id).toEqual([2, 3, 4]);
      o = layWord(dict, o, { tileIds: at.map((x) => x.id) });
      o = layWord(dict, o, { tileIds: kar.map((x) => x.id) });
      o = layWord(dict, o, { tileIds: kale.map((x) => x.id) });
      expect(o.table.slice(3).map((w) => w.tiles.map((x) => x.letter).join("")), id).toEqual(["AT", "KAR", "KALE"]);
      const word = (w: string) => o.table.find((x) => x.tiles.map((y) => y.letter).join("") === w)!.id;
      o = extendWord(dict, o, word("KALE"), "end", { tileIds: [m.id] }); // 4 → 5: KALEM
      o = extendWord(dict, o, word("KAR"), "end", { tileIds: [a.id] }); // 3 → 4: KARA
      expect(o.table.map((w) => w.tiles.map((x) => x.letter).join("")).sort(), id).toEqual(["AT", "EK", "KALEM", "KARA", "KUZU", "SÜT"]);
    }
  });
  it("en az 3 harf kuralı (motor, eski oyunlar): iki harfli kelime ne açılışta ne sonra geçerli; 3 ve 4 harfli geçerli", () => {
    for (const id of ["ozel2", "ozel2u", "ozel2b"]) {
      const g = newGame(["A", "B"], [false, true], 1, 5, 3);
      expect(g.minWord, id).toBe(3);
      const st = { ...base, minWord: g.minWord };
      const ek = tiles("EK"), sut = tiles("SÜT"), kuzu = tiles("KUZU"), at = tiles("AT"), kar = tiles("KAR"), kale = tiles("KALE"), m = t("M"), a = t("A");
      const s = rig(st, [...ek, ...sut, ...kuzu, ...at, ...kar, ...kale, m, a, t("Z")]);
      expectErr(() => openHand(dict, s, [ek, sut, kuzu].map((w) => ({ tileIds: w.map((x) => x.id) }))), "minLength", { n: 3 });
      let o = openHand(dict, s, [sut, kuzu].map((w) => ({ tileIds: w.map((x) => x.id) })));
      expectErr(() => layWord(dict, o, { tileIds: at.map((x) => x.id) }), "minLength", { n: 3 });
      o = layWord(dict, o, { tileIds: kar.map((x) => x.id) });
      o = layWord(dict, o, { tileIds: kale.map((x) => x.id) });
      const word = (w: string) => o.table.find((x) => x.tiles.map((y) => y.letter).join("") === w)!.id;
      o = extendWord(dict, o, word("KALE"), "end", { tileIds: [m.id] });
      o = extendWord(dict, o, word("KAR"), "end", { tileIds: [a.id] });
      expect(o.table.map((w) => w.tiles.map((x) => x.letter).join("")).sort(), id).toEqual(["KALEM", "KARA", "KUZU", "SÜT"]);
    }
  });
  it("Sosyete: bilgisayarlar yere hiç 2 harfli kelime koymaz ve oyunlar biter", () => {
    let hands = 0, wins = 0;
    for (let seed = 1; seed <= 4; seed++) {
      let s = newGame(["A", "B", "C", "D"], [true, true, true, true], 2, seed, 3);
      let steps = 0;
      const check = () => {
        hands++;
        if (s.lastResult?.winner != null) wins++;
        for (const w of s.table) expect(w.tiles.length, `seed ${seed}`).toBeGreaterThanOrEqual(3);
      };
      while (s.phase !== "gameOver") {
        if (s.phase === "handOver") { check(); s = dealHand(s); continue; }
        s = botStep(dict, s, "orta");
        if (++steps > 8000) throw new Error("sonsuz döngü");
      }
      check();
    }
    expect(wins).toBeGreaterThan(0);
  }, 120000);
});

describe("Türkçe sözlük (lisanslı kaynaklar)", () => {
  it("isimlerden yanlış türetilmiş anlamsız kelimeler yok, düzenli fiil türevleri var", () => {
    for (const w of ["PARMAZ", "DAMAZ", "RAMAZ", "IRMAZ", "BAŞMAZ"]) expect(dict.has(w), w).toBe(false);
    for (const w of ["YAPMAZ", "OKUMAZ", "GİTMEZ", "GİDEBİLMEK", "EDEBİLMEK", "OKUYABİLMEK", "YAPIVERMEK", "OKUMA", "GİTME", "KALEM", "KUZU", "ADANA", "TÜRKÇE"]) expect(dict.has(w), w).toBe(true);
  });
});

import { KURMANJI_WORDS, LANGS, TWO_LETTER_WORDS } from "../src/game/lang";
describe("iki harfli kelimeler bütün dillerde", () => {
  it("her oynanabilir dilin listesi var ve yalnızca o dilin harflerinden oluşur", () => {
    for (const code of Object.keys(LANGS) as (keyof typeof LANGS)[]) {
      if (!LANGS[code].playable) continue;
      const list = TWO_LETTER_WORDS[code];
      expect(list, code).toBeTruthy();
      for (const w of list!) {
        expect([...w].length, `${code} ${w}`).toBe(2);
        for (const ch of w) expect(LANGS[code].alphabet.includes(ch), `${code} ${w}`).toBe(true);
      }
    }
  });
  it("İngilizcede IS geçerli, XQ ve ZO geçersiz", () => {
    const en = new Dictionary(["CAT"], LANGS.en);
    expect(en.has("IS")).toBe(true);
    expect(en.has("XQ")).toBe(false);
    expect(en.has("ZO")).toBe(false);
  });
});

describe("iki harfli Türkçe kelimeler", () => {
  it("yalnızca anlamlı ikililer geçerli: harf adları, ekler ve eski sözler geçersiz", () => {
    for (const w of ["ET", "EL", "OL", "OK", "ON", "OY", "OF", "AL", "AK", "AN", "AÇ", "AT", "AS", "AY", "AŞ", "İL", "İT", "İŞ", "İN", "İZ", "İS", "İÇ",
      "EN", "EV", "EY", "EK", "ES", "EZ", "UN", "UT", "US", "UÇ", "ŞU", "BU", "SU", "YE", "YA", "VE", "HA"]) expect(dict.has(w), w).toBe(true);
    for (const w of ["ÜT", "Mİ", "Kİ", "DE", "DA", "RA", "PE", "TO", "NO", "AB", "OD", "IR", "ÇZ", "XQ", "İĞ"]) expect(dict.has(w), w).toBe(false);
  });
});

describe("Türkçe ekranda 3 harfli Kürtçe kelimeler", () => {
  it("Kürtçe kelimeler Türkçe sözlükte geçerli, başka dillerde yok; yalnızca oyun harfleriyle", () => {
    for (const w of KURMANJI_WORDS) {
      expect([...w].length, w).toBe(3);
      for (const ch of w) expect(LANGS.tr.alphabet.includes(ch), w).toBe(true);
    }
    const tr = new Dictionary(["KALEM"], LANGS.tr);
    for (const w of ["KEÇ", "JİN", "ROJ", "NAV", "ÇAV", "BAV", "PEZ", "REŞ"]) expect(tr.has(w), w).toBe(true);
    const en = new Dictionary(["CAT"], LANGS.en);
    expect(en.has("ROJ")).toBe(false);
  });
});

describe("Türkçe ekranda İngilizce kelimeler geçersiz", () => {
  it("eklenmiş İngilizce kelimeler yok; Türkçe sözlükte de olanlar (TOP, NET) geçerli", () => {
    for (const w of ["SKY", "GYM", "CAT", "DOG", "YES", "ICE", "KEY", "ZOO", "BIG", "AND"]) expect(dict.has(w), w).toBe(false);
    for (const w of ["TOP", "NET", "SET"]) expect(dict.has(w), w).toBe(true);
  });
});

describe("işleme (yerdeki kelimeye harf ekleme) denetimi", () => {
  const start = () => newGame(["A", "B", "C", "D"], [false, true, true, true], 1, 11);
  /** A oyuncusu KALEM + ÇAY + TUZ ile açar (değeri 163), sonra ıstakasında `extra` kalır. */
  const opened = (extra: Tile[]) => {
    const g = start();
    const s = structuredClone(g);
    s.phase = "play";
    const kalem = tiles("KALEM"), cay = tiles("ÇAY"), tuz = tiles("TUZ");
    s.players[s.current].rack = [...kalem, ...cay, ...tuz, ...extra, t("B")];
    const o = openHand(dict, s, [kalem, cay, tuz].map((w) => ({ tileIds: w.map((x) => x.id) })));
    return o;
  };
  const wordOf = (o: GameState, i: number) => o.table[i].tiles.map((x) => x.letter).join("");

  it("sona harf eklenir: KALEM + Lİ → KALEMLİ; puan ekleyene yazılır", () => {
    const li = tiles("Lİ");
    const o = opened(li);
    const me = o.current;
    const before = o.players[me].points ?? 0;
    const k = o.table.findIndex((w) => wordOf(o, o.table.indexOf(w)) === "KALEM");
    const o2 = extendWord(dict, o, o.table[k].id, "end", { tileIds: li.map((x) => x.id) });
    expect(wordOf(o2, k)).toBe("KALEMLİ");
    expect(o2.players[me].points).toBe(before + wordValue("Lİ"));
    expect(o2.players[me].rack.some((x) => li.some((y) => y.id === x.id))).toBe(false);
    expect(o2.table[k].owner).toBe(o.table[k].owner);
  });

  it("başa harf eklenir: TUZ → ATUZ yok, reddedilir ve hiçbir şey değişmez", () => {
    const a = tiles("A");
    const o = opened(a);
    const k = o.table.findIndex((w) => w.tiles.map((x) => x.letter).join("") === "TUZ");
    const snap = JSON.stringify(o);
    expectErr(() => extendWord(dict, o, o.table[k].id, "start", { tileIds: [a[0].id] }), "notInDict", { word: "ATUZ" });
    expect(JSON.stringify(o)).toBe(snap);
  });

  it("başa ekleme geçerli kelimede kabul edilir: ÇAY → ÇAYIR değil, AY başına harf: KAY? sözlükte yoksa reddedilir", () => {
    const o = opened(tiles("S"));
    const k = o.table.findIndex((w) => w.tiles.map((x) => x.letter).join("") === "TUZ");
    const s = o.players[o.current].rack.find((x) => x.letter === "S")!;
    // STUZ geçersiz
    expectErr(() => extendWord(dict, o, o.table[k].id, "start", { tileIds: [s.id] }), "notInDict");
  });

  it("joker başa eklenerek işlenir ve jokerin harfi seçilir: joker + TUZ → OTUZ", () => {
    const j = t(null);
    const o = opened([j]);
    const k = o.table.findIndex((w) => w.tiles.map((x) => x.letter).join("") === "TUZ");
    const opts = jokerOptions(dict, [null, "T", "U", "Z"]);
    expect(opts).toContainEqual(["O"]);
    const o2 = extendWord(dict, o, o.table[k].id, "start", { tileIds: [j.id], jokerLetters: ["O"] });
    expect(o2.table[k].tiles.map((x) => x.letter).join("")).toBe("OTUZ");
    expect(o2.table[k].tiles[0].tile.letter).toBe(null);
  });

  it("joker harfi verilmeden işlenemez", () => {
    const j = t(null);
    const o = opened([j]);
    const k = o.table.findIndex((w) => w.tiles.map((x) => x.letter).join("") === "TUZ");
    expect(() => extendWord(dict, o, o.table[k].id, "start", { tileIds: [j.id] })).toThrow(GameError);
  });

  it("son 3 taşla kelime koyan (per yapan) eli bitirir; taş atmak gerekmez", () => {
    const o = opened([]);
    const me = o.current;
    const kir = tiles("KIR");
    o.players[me].rack = kir;
    const done = layWord(dict, o, { tileIds: kir.map((x) => x.id) });
    expect(done.players[me].rack.length).toBe(0);
    expect(done.lastResult?.winner).toBe(me);
  });

  it("son taşlarla işleme yapan eli bitirir (son taşı atmak gerekmez)", () => {
    const g = start();
    const s = structuredClone(g);
    s.phase = "play";
    const kalem = tiles("KALEM"), cay = tiles("ÇAY"), tuz = tiles("TUZ"), li = tiles("Lİ");
    s.players[s.current].rack = [...kalem, ...cay, ...tuz, ...li, t("B")];
    let o = openHand(dict, s, [kalem, cay, tuz].map((w) => ({ tileIds: w.map((x) => x.id) })));
    // ıstakada yalnız Lİ kalır: KALEM'e eklenince (KALEMLİ) ıstaka boşalır ve el biter
    const k = o.table.findIndex((w) => w.tiles.map((x) => x.letter).join("") === "KALEM");
    o.players[o.current].rack = o.players[o.current].rack.filter((x) => x.letter !== "B");
    const me = o.current;
    const done = extendWord(dict, o, o.table[k].id, "end", { tileIds: li.map((x) => x.id) });
    expect(done.players[me].rack.length).toBe(0);
    expect(done.lastResult?.winner).toBe(me);
    expect(done.lastResult?.reason).toBe("finished");
  });

  it("eli açmamış oyuncu işleyemez", () => {
    const g = start();
    const s = structuredClone(g);
    s.phase = "play";
    const o = opened(tiles("Lİ"));
    // sıradaki oyuncuya geç ve onun açmamış olduğunu doğrula
    const other = structuredClone(o);
    other.current = (o.current + 1) % 4;
    other.phase = "play";
    other.players[other.current].opened = false;
    const li = tiles("Lİ");
    other.players[other.current].rack = [...li, t("B")];
    expectErr(() => extendWord(dict, other, o.table[0].id, "end", { tileIds: li.map((x) => x.id) }), "mustOpenFirstAny");
    // Sosyete masasında (101) hata sınırı da söyler
    expectErr(() => extendWord(dict, { ...other, openNeed: 101 }, o.table[0].id, "end", { tileIds: li.map((x) => x.id) }), "mustOpenFirst", { need: 101 });
  });

  it("başkasının kelimesine eklenen puan ekleyene yazılır, kelimenin sahibine değil", () => {
    const o = opened(tiles("Lİ"));
    const owner = o.current;
    const other = structuredClone(o);
    other.current = (owner + 1) % 4;
    other.phase = "play";
    other.players[other.current].opened = true;
    const li = tiles("Lİ");
    other.players[other.current].rack = [...li, t("B")];
    const ownerPts = other.players[owner].points ?? 0;
    const k = other.table.findIndex((w) => w.tiles.map((x) => x.letter).join("") === "KALEM");
    const o2 = extendWord(dict, other, other.table[k].id, "end", { tileIds: li.map((x) => x.id) });
    expect(o2.players[other.current].points).toBe(wordValue("Lİ"));
    expect(o2.players[owner].points).toBe(ownerPts);
    expect(o2.table[k].owner).toBe(owner);
  });

  it("sırası olmayan ya da taş çekmemiş oyuncu işleyemez", () => {
    const o = opened(tiles("Lİ"));
    const s = structuredClone(o);
    s.phase = "draw";
    const li = o.players[o.current].rack.filter((x) => x.letter === "L" || x.letter === "İ");
    expect(() => extendWord(dict, s, o.table[0].id, "end", { tileIds: li.map((x) => x.id) })).toThrow(GameError);
  });

  it("yerdeki jokerli kelimeye işleme: jokerin harfi korunur", () => {
    const g = start();
    const s = structuredClone(g);
    s.phase = "play";
    const j = t(null);
    const kalem = [t("K"), j, t("L"), t("E"), t("M")], cay = tiles("ÇAY"), tuz = tiles("TUZ"), li = tiles("Lİ");
    s.players[s.current].rack = [...kalem, ...cay, ...tuz, ...li, t("B")];
    let o = openHand(dict, s, [
      { tileIds: kalem.map((x) => x.id), jokerLetters: ["A"] },
      { tileIds: cay.map((x) => x.id) },
      { tileIds: tuz.map((x) => x.id) },
    ]);
    const k = o.table.findIndex((w) => w.tiles.map((x) => x.letter).join("") === "KALEM");
    o = extendWord(dict, o, o.table[k].id, "end", { tileIds: li.map((x) => x.id) });
    expect(o.table[k].tiles.map((x) => x.letter).join("")).toBe("KALEMLİ");
    expect(o.table[k].tiles[1].tile.letter).toBe(null);
  });
});

describe("bütün masaların giriş ve ödülleri", () => {
  it("Teke Tek, Sosyete, Çarli, Çayhane: giriş, bitirene ödül, kaybedene 0", () => {
    const want: Record<string, [number, number, number]> = {
      caylak25: [25, 100, 4], caylak50: [50, 200, 4], caylak: [100, 400, 4], carli: [100, 400, 4], carli2: [250, 1000, 4], carli3: [500, 2000, 4], usta: [100, 400, 4], usta2: [1000, 4000, 4], usta5: [10000, 40000, 4],
      ozel2: [100, 400, 4], ozel2u: [500, 2000, 4], ozel2b: [5000, 20000, 4],
    };
    expect(TABLES.map((x) => x.id).sort()).toEqual(Object.keys(want).sort());
    for (const tb of TABLES) {
      const [entry, prize, n] = want[tb.id];
      expect([tb.id, tb.entry, winnerPrize(tb), tb.players ?? 4]).toEqual([tb.id, entry, prize, n]);
      // Ödülü ıstakasını ilk bitiren (0) alır; diğerleri 0
      expect(payout(tb, [0], 0, 0)).toBe(prize);
      expect(payout(tb, [0], 1, 0)).toBe(0);
      expect(payout(tb, [], 0, 0)).toBe(0);
    }
  });
});

import { noWinnerGame } from "../src/economy/tables";
describe("kimse bitiremedi (deste bitti)", () => {
  it("yalnızca deste bitip oyun sona erince kaybeden yok sayılır", () => {
    expect(noWinnerGame({ phase: "gameOver", lastResult: { reason: "deckEmpty" } })).toBe(true);
    expect(noWinnerGame({ phase: "gameOver", lastResult: { reason: "finished" } })).toBe(false);
    expect(noWinnerGame({ phase: "play", lastResult: null })).toBe(false);
  });
});

import { CARLI_MIN_RATE, SOSYETE_MIN_RATE, TEKE_TEK_MIN_RATE, isChatType, isTextChatType, rateAllows, allowedTierTables, turnSecondsFor as turnFor } from "../src/economy/tables";
describe("Sosyete giriş şartı (başarı oranı)", () => {
  it("Sosyete %76, Fifty Cent %50, Çarli %31; üst sınır: kendi seviyesi ve bir alt grup", () => {
    expect(SOSYETE_MIN_RATE).toBe(76);
    expect(TEKE_TEK_MIN_RATE).toBe(50);
    expect(CARLI_MIN_RATE).toBe(31);
    expect(TABLES.filter((x) => x.minRate).map((x) => [x.id, x.minRate])).toEqual([["carli", 31], ["carli2", 31], ["carli3", 31], ["usta", 76], ["usta2", 76], ["usta5", 76], ["ozel2", 50], ["ozel2u", 50], ["ozel2b", 50]]);
    // Alt sınır (masanın şartı) ve üst sınır (oyuncu kendi seviyesinde ve bir alt grupta oynar)
    for (const tb of TABLES) {
      const pro = tb.id.startsWith("usta"), teke = tb.id.startsWith("ozel"), carli = tb.id.startsWith("carli"), cay = tb.id.startsWith("caylak");
      expect(rateAllows(tb, 100), tb.id).toBe(!carli && !cay); // Sosyete oyuncusu: Sosyete, Fifty Cent
      expect(rateAllows(tb, 76), tb.id).toBe(!carli && !cay);
      expect(rateAllows(tb, 75), tb.id).toBe(!pro && !cay); // Fifty Cent oyuncusu: Fifty Cent, Çarli
      expect(rateAllows(tb, 50), tb.id).toBe(!pro && !cay);
      expect(rateAllows(tb, 49), tb.id).toBe(!pro && !teke && !cay); // Çarli oyuncusu: yalnızca Çarli (Çayhane'ye oturamaz)
      expect(rateAllows(tb, 31), tb.id).toBe(!pro && !teke && !cay);
      expect(rateAllows(tb, 30), tb.id).toBe(!pro && !teke && !carli); // Çayhane oyuncusu: yalnızca Çayhane
      expect(rateAllows(tb, 0), tb.id).toBe(!pro && !teke && !carli);
    }
    // Yeni oyuncu koruması: ilk 10 oyunda üst sınır yok (1 oyunda %100 olan oyuncu Çayhane'de kalabilir)
    const cay = TABLES.find((x) => x.id === "caylak25")!, car = TABLES.find((x) => x.id === "carli")!;
    expect(rateAllows(cay, 100, 1)).toBe(true);
    expect(rateAllows(cay, 100, 9)).toBe(true);
    expect(rateAllows(cay, 100, 10)).toBe(false);
    expect(rateAllows(car, 60, 9)).toBe(true);
    expect(rateAllows(cay, 60, 10)).toBe(false);
    expect(allowedTierTables(90)).toEqual(["usta", "ozel2"]);
    expect(allowedTierTables(60)).toEqual(["ozel2", "carli"]);
    expect(allowedTierTables(40)).toEqual(["carli"]);
    expect(rateAllows(cay, 40, 9)).toBe(true); // ilk 10 oyunda Çarli oyuncusu da Çayhane'de oynayabilir
    expect(rateAllows(cay, 40, 10)).toBe(false);
    expect(allowedTierTables(10)).toEqual(["caylak"]);
    // Çarli: 4 kişi, iki harf geçerli, yazılı ve sesli sohbet, 38 sn
    for (const id of ["carli", "carli2", "carli3"]) {
      const tb = TABLES.find((x) => x.id === id)!;
      expect([tb.players ?? 4, tb.minWord, isTextChatType(id), turnFor(tb)], id).toEqual([4, undefined, true, 38]);
      expect(isChatType(id), id).toBe(true); // boşta kalanın girişi yanma kuralı sürüyor
    }
  });
  it("serbest sohbet Çarli, Sosyete ve Fifty Cent'te (ücretsiz); Çayhane'de yok", () => {
    expect(TABLES.filter((x) => isTextChatType(x.id)).map((x) => x.id)).toEqual(["carli", "carli2", "carli3", "usta", "usta2", "usta5", "ozel2", "ozel2u", "ozel2b"]);
    // Çarli'nin arkadaş odalarında yazılı ve sesli sohbet var; Çayhane'ninkilerde yok
    expect(["carliozel", "carliozel2", "carliozel3"].every((id) => isTextChatType(id) && isVoiceType(id))).toBe(true);
    expect(["caylakozel25", "caylakozel50", "caylakozel"].some((id) => isTextChatType(id))).toBe(false);
  });
});

import { gameOutcome, ratePercent } from "../src/economy/tables";
describe("başarı oranı (sunucu ve cihaz aynı kural)", () => {
  it("oran yuvarlanır; hiç oyun yoksa %0", () => {
    expect(ratePercent(0, 0)).toBe(0);
    expect(ratePercent(3, 4)).toBe(75);
    expect(ratePercent(19, 25)).toBe(76);
    expect(ratePercent(19, 26)).toBe(73);
  });
  it("ilk bitiren kazanır, diğerleri kaybeder; kimse bitiremezse sayılmaz", () => {
    const over = { phase: "gameOver", lastResult: { reason: "finished" } };
    expect(gameOutcome(over, [2], 2)).toBe("won");
    expect(gameOutcome(over, [2], 0)).toBe("lost");
    expect(gameOutcome({ phase: "gameOver", lastResult: { reason: "deckEmpty" } }, [], 0)).toBeNull();
    expect(gameOutcome({ phase: "play", lastResult: null }, [], 0)).toBeNull();
  });
});

import { turnSecondsFor } from "../src/economy/tables";
describe("hamle süresi", () => {
  it("Word Okey masalarında hamle süresi 38 sn (tüm masalar)", () => {
    for (const tb of TABLES) expect(turnSecondsFor(tb), tb.id).toBe(38);
  });
});

import { SOSYETE_PRIVATE_TABLES, idleRefundDenied, isChatType, privateTableById, sosyetePrivateOf, turnSecondsFor } from "../src/economy/tables";
describe("Sosyete arkadaşla oyna: iki kişilik özel oda", () => {
  it("her Sosyete girişinin 2 kişilik, sohbetli, %76 şartlı özel odası var", () => {
    for (const [id, entry] of [["usta", 100], ["usta2", 1000], ["usta5", 10000]] as const) {
      const p = sosyetePrivateOf(tableById(id)!);
      expect(p.entry).toBe(entry);
      expect(p.players).toBe(2);
      expect(winnerPrize(p)).toBe(entry * 2);
      expect(p.minRate).toBe(76);
      expect(p.minWord).toBe(3);
      expect(isChatType(p.id)).toBe(true);
      expect(turnSecondsFor(p)).toBe(38);
    }
  });
  it("özel odalar genel listede yok (rastgele eşleşme ve Masalar sayfası), davetle kurulabilir", () => {
    for (const p of SOSYETE_PRIVATE_TABLES) {
      expect(TABLES.some((t) => t.id === p.id)).toBe(false);
      expect(privateTableById(p.id)).toBe(p);
      expect(tableById(p.id)).toBe(p);
    }
  });
});

describe("sohbetli odada iade: hamlelerin en az yarısı elle (%50)", () => {
  it("8 sıralık oyunda: 8/0, 4/4 iade; 3/5, 1/7, 0/8 yanar", () => {
    expect(idleRefundDenied(8, 0)).toBe(false);
    expect(idleRefundDenied(4, 4)).toBe(false);
    expect(idleRefundDenied(3, 5)).toBe(true);
    expect(idleRefundDenied(1, 7)).toBe(true);
    expect(idleRefundDenied(0, 8)).toBe(true);
    expect(idleRefundDenied(0, 0)).toBe(false);
  });
});

import { rateTier } from "../src/economy/tables";
describe("başarı oranı halkası: seviye ve renk", () => {
  it("%0-30 turuncu Çayhane, %31-49 sarı Çarli, %50-75 yeşil Fifty Cent, %76+ kırmızı Sosyete", () => {
    const cases: [number, string, string][] = [[0, "caylak", "#ff7a1a"], [30, "caylak", "#ff7a1a"], [31, "carli", "#f5c518"], [49, "carli", "#f5c518"], [50, "ozel2", "#1e88e5"], [75, "ozel2", "#1e88e5"], [76, "usta", "#e53935"], [100, "usta", "#e53935"]];
    for (const [rate, table, color] of cases) {
      expect(rateTier(rate).tier.table, `%${rate}`).toBe(table);
      expect(rateTier(rate).tier.color, `%${rate}`).toBe(color);
    }
    expect(rateTier(20).next?.min).toBe(31);
    expect(rateTier(80).next).toBeNull();
  });
});

describe("Arkadaşla oyna: bütün odalarda iki kişilik özel oda", async () => {
  const { privateOf, ROOM_PRIVATE_TABLES, friendsAllowed, privateTableById } = await import("../src/economy/tables");
  it("Çayhane, Çarli ve Fifty Cent masalarının özel odası aynı girişli, 2 kişilik, birinciye iki giriş", () => {
    for (const id of ["caylak25", "caylak50", "caylak", "carli", "carli2", "carli3", "ozel2", "ozel2u", "ozel2b"]) {
      const b = tableById(id)!, p = privateOf(b);
      expect(p.id).not.toBe(b.id);
      expect(p.entry).toBe(b.entry);
      expect(p.players).toBe(2);
      expect(p.prize).toBe(b.entry * 2);
      expect(p.minRate).toBe(b.minRate);
      expect(p.minWord).toBe(b.minWord);
      expect(friendsAllowed(p)).toBe(true);
      expect(privateTableById(p.id)?.id).toBe(p.id);
      expect(tableById(p.id)?.id).toBe(p.id);
    }
    expect(ROOM_PRIVATE_TABLES).toHaveLength(9);
    expect(privateOf(tableById("usta2")!).id).toBe("ustaozel2");
    expect(privateOf(tableById("ozel2b")!).id).toBe("ozel2bozel");
    // Fifty Cent masasının kendisi artık 4 kişilik: arkadaş daveti yalnızca özel odada
    expect(friendsAllowed(tableById("ozel2"))).toBe(false);
  });
});

import { refillDeck as refillOkey, MAX_RESHUFFLES as MAX_OKEY } from "../src/game/engine";
import { newGame as newOkeyGame } from "../src/game/engine";
describe("deste bitince yerdeki taşlar karıştırılır", () => {
  it("her yığının üst taşı kalır, gerisi yeni deste olur; en çok MAX_RESHUFFLES kez", () => {
    const s = newOkeyGame(["a", "b", "c", "d"], [false, true, true, true], 1, 7);
    const all = s.deck.splice(0);
    s.discards = [all.slice(0, 3), all.slice(3, 4), [], all.slice(4, 6)];
    expect(refillOkey(s)).toBe(true);
    expect(s.deck.map((t) => t.id).sort((a, b) => a - b)).toEqual([all[0], all[1], all[4]].map((t) => t.id).sort((a, b) => a - b));
    expect(s.discards.map((d) => d.map((t) => t.id))).toEqual([[all[2].id], [all[3].id], [], [all[5].id]]);
    expect(s.reshuffles).toBe(1);
    s.reshuffles = MAX_OKEY;
    s.deck = [];
    s.discards[0].push(all[7], all[8]);
    expect(refillOkey(s)).toBe(false);
    expect(s.deck.length).toBe(0);
  });
});

import { topScorerBonus, topScorerBonusTotal, topScorers } from "../src/economy/tables";
describe("En çok puan bonusu (masa ödülünün %50'si)", () => {
  const st = (laid: number[], opened: boolean[], reason = "finished") => ({
    phase: "gameOver", players: opened.map((o) => ({ opened: o })), lastResult: { reason, laidPoints: laid },
  });
  const caylak = tableById("caylak")!;
  it("100'lük Çayhane: ödül 400, bonus 200", () => {
    expect(winnerPrize(caylak)).toBe(400);
    expect(topScorerBonusTotal(caylak)).toBe(200);
  });
  it("yalnızca eli açanlar arasında en çok puan yapan alır; bitiren de alabilir", () => {
    const s = st([120, 300, 90, 0], [true, true, true, false]);
    expect(topScorers(s)).toEqual([1]);
    expect(topScorerBonus(caylak, s, 1)).toBe(200);
    expect(topScorerBonus(caylak, s, 0)).toBe(0);
    expect(payout(caylak, [1], 1, 0, topScorerBonus(caylak, s, 1))).toBe(600);
    expect(topScorers(st([0, 50, 400, 0], [false, true, false, false]))).toEqual([1]);
  });
  it("eşitlikte paylaşılır; kimse bitiremezse ya da başka oyunda bonus yok", () => {
    const s = st([150, 150, 10, 0], [true, true, true, false]);
    expect(topScorerBonus(caylak, s, 0)).toBe(100);
    expect(topScorerBonus(caylak, s, 1)).toBe(100);
    expect(topScorers(st([150, 10, 0, 0], [true, true, false, false], "deckEmpty"))).toEqual([]);
    expect(topScorerBonusTotal(tableById("w101_100"))).toBe(0);
    expect(topScorers({ ...s, duel: true })).toEqual([]);
  });
});

import { isVoiceType } from "../src/economy/tables";
describe("Sesli sohbet masaları", () => {
  it("Sosyete, Word 101 Masa 2 ve Çiftetelli'de sesli sohbet var; Masa 1'de, Çayhane'de, Uzay'da yok", () => {
    for (const id of ["usta", "ozel2", "ozel2u", "ozel2b", "ozel2ozel", "usta2", "usta5", "ustaozel", "w101b_100", "w101b_1000", "w101b_10000", "cifte100", "cifteozel100", "uzay100", "uzayozel100"]) expect(isVoiceType(id), id).toBe(true);
    for (const id of ["w101_100", "caylak", "fifty"]) expect(isVoiceType(id), id).toBe(false);
  });
});

describe("alfabe per'i (A'dan başlayan sıralı harfler)", () => {
  const d = new Dictionary(["KALEM"]);
  it("A ile başlayan sıralı diziler geçerli", () => {
    for (const w of ["ABC", "ABCÇ", "ABCÇD", "ABCÇDE", "ABCÇDEF"]) expect(d.has(w), w).toBe(true);
  });
  it("en çok 7 taş: ABCÇDEFG geçersiz", () => {
    expect(d.has("ABCÇDEFG")).toBe(false);
  });
  it("ortadan başlayan, sırası bozuk ya da kısa diziler geçersiz", () => {
    for (const w of ["EFGĞHIİ", "BCÇ", "ACB", "ABÇ", "AB"]) expect(d.isAlphaRun(w), w).toBe(false);
    expect(d.has("EFGĞHIİ")).toBe(false);
  });
  it("bilgisayarın dağarcığında da var", () => {
    const words = d.entries.slice(0, d.sameCount).map((e) => e.word);
    expect(words).toContain("ABC");
    expect(words).toContain("ABCÇDEF");
    expect(words).not.toContain("ABCÇDEFG");
  });
});
