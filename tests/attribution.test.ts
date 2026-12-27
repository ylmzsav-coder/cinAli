import { describe, expect, it } from "vitest";
import { parseSource } from "../src/attribution";

describe("reklam kaynağı (utm)", () => {
  it("utm_source, medium ve campaign okunur", () => {
    expect(parseSource("?utm_source=tiktok&utm_medium=video&utm_campaign=ucak-video", "web", 1)).toEqual({ source: "tiktok", medium: "video", campaign: "ucak-video", via: "web", at: 1 });
  });
  it("Play referrer metni (soru işaretsiz) okunur", () => {
    expect(parseSource("utm_source=google-play&utm_medium=organic", "play", 1)).toEqual({ source: "google-play", medium: "organic", campaign: undefined, via: "play", at: 1 });
  });
  it("davet bağlantısı 'davet' sayılır; boş adres kaynak vermez; tehlikeli karakter atılır", () => {
    expect(parseSource("?davet=ABC123", "web", 1)?.source).toBe("davet");
    expect(parseSource("", "web", 1)).toBeNull();
    expect(parseSource("?utm_source=<script>", "web", 1)?.source).toBe("script");
  });
});
