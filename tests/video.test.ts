import { describe, expect, it } from "vitest";
import { formatDuration, sampleTimes, VIDEO_MAX_BYTES, VIDEO_MAX_SEC } from "../src/video";

describe("kısa video", () => {
  it("sınırlar: 30 sn, 20 MB", () => {
    expect(VIDEO_MAX_SEC).toBe(30);
    expect(VIDEO_MAX_BYTES).toBe(20 * 1024 * 1024);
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
  it("süre biçimi", () => {
    expect(formatDuration(0)).toBe("0:00");
    expect(formatDuration(7.4)).toBe("0:07");
    expect(formatDuration(29.6)).toBe("0:30");
    expect(formatDuration(75)).toBe("1:15");
  });
});
