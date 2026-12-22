import { describe, expect, it } from "vitest";
import { formatDuration, sampleTimes, shrinkSize, trimRange, VIDEO_MAX_BYTES, VIDEO_MAX_SEC, VIDEO_PER_DAY } from "../src/video";

describe("kısa video", () => {
  it("sınırlar (ücretsiz pay için): 15 sn, 5 MB, günde 1", () => {
    expect(VIDEO_MAX_SEC).toBe(15);
    expect(VIDEO_MAX_BYTES).toBe(5 * 1024 * 1024);
    expect(VIDEO_PER_DAY).toBe(1);
  });
  it("denetlenen kareler: en az 3, en çok 20, videonun içinde ve sıralı", () => {
    expect(sampleTimes(1)).toHaveLength(3);
    expect(sampleTimes(15)).toHaveLength(10);
    expect(sampleTimes(30)).toHaveLength(20);
    expect(sampleTimes(300)).toHaveLength(20);
    for (const d of [0.5, 7, 30]) {
      const t = sampleTimes(d);
      expect(t.every((x, i) => x > 0 && x < d && (i === 0 || x > t[i - 1]))).toBe(true);
    }
  });
  it("küçültme boyutu: uzun kenar en çok 640 (360p), kenarlar çift, küçük video büyütülmez", () => {
    expect(shrinkSize(1920, 1080)).toEqual({ w: 640, h: 360 });
    expect(shrinkSize(1080, 1920)).toEqual({ w: 360, h: 640 });
    expect(shrinkSize(3840, 2160)).toEqual({ w: 640, h: 360 });
    expect(shrinkSize(480, 270)).toEqual({ w: 480, h: 270 });
    expect(shrinkSize(1000, 1000)).toEqual({ w: 640, h: 640 });
  });
  it("kırpma: bölüm en çok 15 sn ve videonun içinde", () => {
    expect(trimRange(60, 0)).toEqual({ start: 0, end: 15 });
    expect(trimRange(60, 20)).toEqual({ start: 20, end: 35 });
    expect(trimRange(60, 58)).toEqual({ start: 45, end: 60 });
    expect(trimRange(60, -3)).toEqual({ start: 0, end: 15 });
    expect(trimRange(10, 4)).toEqual({ start: 0, end: 10 });
  });
  it("süre biçimi", () => {
    expect(formatDuration(0)).toBe("0:00");
    expect(formatDuration(7.4)).toBe("0:07");
    expect(formatDuration(29.6)).toBe("0:30");
    expect(formatDuration(75)).toBe("1:15");
  });
});
