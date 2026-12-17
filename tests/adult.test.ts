import { describe, expect, it } from "vitest";
import { containsAdult } from "../functions/src/adult";
import { checkText } from "../src/feed";

describe("+18 yazı denetimi", () => {
  it("cinsel içerik ve +18 yakalanır", () => {
    for (const s of ["seks partneri arıyorum", "SEKSİ fotoğraflar", "+18 içerik", "18+ grup", "porno izle", "nude pics", "Sexy girl", "onlyfans hesabım", "erotik hikaye", "müstehcen resim", "seeeks"]) {
      expect(containsAdult(s), s).toBe(true);
    }
  });
  it("masum yazılar geçer", () => {
    for (const s of [
      "En tehlikeli insan tipi az anlayan, çok inanandır. Anton Çehov",
      "Seksen yaşındaki dedem okeyde yendi", "Sexta-feira jogamos", "Nudelsuppe", "çıplak gözle görülmez",
      "18 yaşında", "2018'de başladım", "+180 puan", "Benimle 10.000'lik düello yapmak isteyen yorum yazsın", "Nü olmayan bir tablo: nüans",
    ]) {
      expect(containsAdult(s), s).toBe(false);
    }
  });
  it("istemci denetimi +18 yazıyı reddeder", () => {
    expect(checkText("+18 sohbet", 280)).toBe("adult");
    expect(checkText("Güzel bir söz", 280)).toBe("ok");
  });
});
