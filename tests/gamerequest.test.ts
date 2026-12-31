import { describe, expect, it } from "vitest";
import { GAME_REQUEST_GAMES, LOCAL_REQUEST_GAMES, ONLINE_GAMES, friendTableForRate, sameTier } from "../src/economy/tables";

// Profildeki arkadaş listesinden oyun isteği: yalnızca aynı seviyedeki (yüzdelik kategori) arkadaşa
describe("oyun isteği", () => {
  it("aynı seviye: Çayhane, Çarli, Fifty Cent, Sosyete ayrı ayrı", () => {
    expect(sameTier(0, 30)).toBe(true);
    expect(sameTier(30, 31)).toBe(false);
    expect(sameTier(31, 49)).toBe(true);
    expect(sameTier(49, 50)).toBe(false);
    expect(sameTier(50, 75)).toBe(true);
    expect(sameTier(75, 76)).toBe(false);
    expect(sameTier(76, 100)).toBe(true);
  });
  it("seviyenin iki kişilik özel odası açılır", () => {
    expect(friendTableForRate(10)).toMatchObject({ id: "caylakozel25", players: 2 });
    expect(friendTableForRate(40).id).toBe("carliozel");
    expect(friendTableForRate(60).id).toBe("ozel2ozel");
    expect(friendTableForRate(90).id).toBe("ustaozel");
  });
  it("8 oyun listelenir (son eklenen Pişti, Tavla, Okey, 101 Okey dahil); çevrimiçi masası olanlar", () => {
    expect(GAME_REQUEST_GAMES).toEqual(["okey", "uzay", "cifte", "pisti", "tavla", "batak", "numokey", "okey101"]); // Word 101 yok
    expect(LOCAL_REQUEST_GAMES).toEqual(["tavla", "batak", "numokey", "okey101"]);
    expect(ONLINE_GAMES).toEqual(["okey", "uzay", "cifte", "pisti"]);
  });
});
