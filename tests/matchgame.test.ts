// Çek-at ekranı (Uzay) ıstaka yuvaları: okey ıstakası gibi yerleşim.
import { describe, expect, it } from "vitest";

describe("Çek-at ıstaka yuvaları (okey ıstakası gibi)", async () => {
  const { layoutSlots, placeAt, RACK_SLOTS } = await import("../src/ui/MatchGame");
  const T = (id: number) => ({ id, fig: "mars" }) as never;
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
