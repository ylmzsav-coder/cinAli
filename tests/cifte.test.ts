// Çifte Telli: deste, dağıtım, çift sayımı , çek-at akışı ve bilgisayarla oyun sonu.
import { describe, expect, it } from "vitest";
import { CTile, FIGURES, FigId, botStep, createSet, discardTile, drawTile, isComplete, newCifte, pairCount, prevOf, takeDiscard } from "../src/cifte/engine";

const tiles = (figs: (FigId | null)[]): CTile[] => figs.map((fig, id) => ({ id, fig }));
const count = (s: ReturnType<typeof newCifte>) => s.deck.length + s.players.reduce((n, p) => n + p.rack.length, 0) + s.discards.reduce((n, d) => n + d.length, 0);

describe("Çifte Telli", () => {
  it("98 taş: 12 figürden 8'er, 2 Joker; herkese 12, başlayana 13 (goril yok)", () => {
    const set = createSet();
    expect(set.length).toBe(98);
    expect(FIGURES.length).toBe(12);
    expect(FIGURES.some((f) => f.startsWith("goril"))).toBe(false);
    for (const f of FIGURES) expect(set.filter((t) => t.fig === f).length).toBe(8);
    expect(set.filter((t) => t.fig === null).length).toBe(2);
    const s = newCifte(["A", "B", "C", "D"], [false, true, true, true], 7);
    expect(s.players.map((p) => p.rack.length).sort()).toEqual([12, 12, 12, 13]);
    expect(s.players[s.current].rack.length).toBe(13);
    expect(s.phase).toBe("discard");
    expect(count(s)).toBe(98);
  });

  it("6 farklı çift: her hayvandan bir çift; Joker eksik eşin yerine geçer", () => {
    const six: FigId[] = ["aslan-e", "aslan-d", "koyun-e", "koyun-d", "sigir-e", "sigir-d", "tavuk-e", "tavuk-d", "geyik-e", "geyik-d", "tarzan-e", "tarzan-d"];
    expect(isComplete(tiles(six))).toBe(true);
    // iki erkek aslan çift değildir
    expect(isComplete(tiles(["aslan-e", "aslan-e", ...six.slice(2)]))).toBe(false);
    expect(pairCount(tiles(["aslan-e", "aslan-e", ...six.slice(2)]))).toBe(5);
    // aynı hayvanın ikinci çifti sayılmaz
    expect(isComplete(tiles(["koyun-e", "koyun-d", ...six.slice(2)]))).toBe(false);
    expect(pairCount(tiles(["aslan-e", "aslan-d", "aslan-e", "aslan-d"]))).toBe(1);
    // Joker eşsiz taşın eşi olur
    expect(isComplete(tiles(["aslan-e", null, ...six.slice(2)]))).toBe(true);
    // iki Joker, hiç olmayan hayvanın çifti olur
    expect(isComplete(tiles([null, null, ...six.slice(2)]))).toBe(true);
    // Joker aynı hayvanın ikinci çiftini tamamlamaz
    expect(isComplete(tiles(["koyun-e", null, ...six.slice(2)]))).toBe(false);
    // 12 taş değilse bitmez
    expect(isComplete(tiles(six.slice(0, 10)))).toBe(false);
  });

  it("çek-at: önce çekilir/alınır, sonra atılır; sıra sağa geçer, soldakinin taşı alınabilir", () => {
    let s = newCifte(["A", "B", "C", "D"], [false, true, true, true], 11);
    const a = s.current;
    expect(() => drawTile(s)).toThrow("notNow");
    const out = s.players[a].rack[0].id;
    s = discardTile(s, out);
    const b = s.current;
    expect(b).toBe((a + 1) % 4);
    expect(s.phase).toBe("draw");
    expect(() => discardTile(s, s.players[b].rack[0].id)).toThrow("drawFirst");
    expect(prevOf(b)).toBe(a);
    s = takeDiscard(s);
    expect(s.players[b].rack.map((t) => t.id)).toContain(out);
    expect(s.players[b].rack.length).toBe(13);
    s = discardTile(s, s.players[b].rack[0].id);
    const c = s.current;
    const deck = s.deck.length;
    s = drawTile(s);
    expect(s.deck.length).toBe(deck - 1);
    expect(s.players[c].rack.length).toBe(13);
    expect(count(s)).toBe(98);
  });

  it("taşı atınca 6 farklı çift tamamlanan kazanır", () => {
    const s = newCifte(["A", "B", "C", "D"], [false, true, true, true], 3);
    const g = structuredClone(s);
    const six: FigId[] = ["aslan-e", "aslan-d", "koyun-e", "koyun-d", "sigir-e", "sigir-d", "tavuk-e", "tavuk-d", "geyik-e", "geyik-d", "tarzan-e", "tarzan-d"];
    g.players[g.current].rack = tiles([...six, "tarzan-e"]).map((t) => ({ ...t, id: 1000 + t.id }));
    const w = g.current;
    const e = discardTile(g, 1012);
    expect(e.phase).toBe("over");
    expect(e.winner).toBe(w);
  });

  it("deste biterse berabere", () => {
    let s = newCifte(["A", "B", "C", "D"], [false, true, true, true], 5);
    s = discardTile(s, s.players[s.current].rack[0].id);
    s = { ...s, deck: [], discards: s.discards.map(() => []) };
    s = drawTile(s);
    expect(s.phase).toBe("over");
    expect(s.winner).toBeNull();
  });

  it("bilgisayarlar oyunu bitirir, taş kaybolmaz; kazananın 12 taşı 6 farklı çift", () => {
    for (let seed = 1; seed <= 30; seed++) {
      let s = newCifte(["A", "B", "C", "D"], [true, true, true, true], seed);
      let k = 0;
      while (s.phase !== "over" && k++ < 3000) { s = botStep(s); expect(count(s)).toBe(98); }
      expect(s.phase).toBe("over");
      if (s.winner != null) expect(isComplete(s.players[s.winner].rack)).toBe(true);
    }
  });
});

describe("Çifte Telli ıstaka yuvaları (okey ıstakası gibi)", async () => {
  const { layoutSlots, placeAt, RACK_SLOTS } = await import("../src/ui/CifteTelli");
  const T = (id: number) => ({ id, fig: "aslan-e" }) as never;
  it("alınan taşın yeri boş kalır, yeni taş ilk boş yuvaya", () => {
    const s = layoutSlots([1, 2, 3, null, 4], [T(1), T(3), T(4), T(9)]);
    expect(s.length).toBe(RACK_SLOTS);
    expect(s.slice(0, 5)).toEqual([1, 9, 3, null, 4]);
  });
  it("boş yuvaya bırakma yalnızca o yuvayı doldurur; dolu yuvaya bırakınca en yakın boşluğa doğru kayar", () => {
    expect(placeAt([1, null, 3, null], 3, 7)).toEqual([1, null, 3, 7]);
    expect(placeAt([1, 2, 3, null], 1, 7)).toEqual([1, 7, 2, 3]);
    expect(placeAt([null, 2, 3, 4], 2, 7)).toEqual([2, 3, 7, 4]);
  });
});
