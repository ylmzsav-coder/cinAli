import { describe, expect, it } from "vitest";
import { verdict } from "../src/photoverdict";

describe("uygunsuz resim kararı", () => {
  it("sıradan fotoğraf ve çizim geçer", () => {
    expect(verdict({ Neutral: 0.9, Drawing: 0.05, Sexy: 0.03, Porn: 0.01, Hentai: 0.01 })).toBe(false);
    expect(verdict({ Drawing: 0.8, Neutral: 0.15, Hentai: 0.05 })).toBe(false);
    expect(verdict({ Neutral: 0.5, Sexy: 0.45, Porn: 0.05 })).toBe(false);
  });
  it("müstehcen, çizim müstehcen ve açık-saçık reddedilir", () => {
    expect(verdict({ Porn: 0.7, Sexy: 0.2 })).toBe(true);
    expect(verdict({ Hentai: 0.5, Drawing: 0.5 })).toBe(true);
    expect(verdict({ Porn: 0.25, Hentai: 0.25, Neutral: 0.5 })).toBe(true);
    expect(verdict({ Sexy: 0.8, Neutral: 0.2 })).toBe(true);
    expect(verdict({ Sexy: 0.62, Porn: 0.25, Neutral: 0.11, Hentai: 0.02 })).toBe(false); // renkli kuş resmi (yanlış alarm)
  });
});
