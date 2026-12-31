import { describe, expect, it } from "vitest";
import { axisMax, compactNumber, rangeDays } from "./overview";

describe("rangeDays", () => {
  it("accepts the offered ranges only", () => {
    expect(rangeDays("7")).toBe(7);
    expect(rangeDays("90")).toBe(90);
    for (const value of [undefined, "31", "-7", ["7", "30"]]) expect(rangeDays(value)).toBe(30);
  });
});

describe("axisMax", () => {
  it("gives a round top that fits the data and halves to a whole number", () => {
    for (const value of [0, 1, 2, 3, 7, 9, 11, 25, 99, 101, 12_345, 4_300_000, 999_999_999]) {
      const top = axisMax(value);
      expect(top).toBeGreaterThanOrEqual(value);
      expect(Number.isInteger(top / 2)).toBe(true);
    }
    expect([axisMax(0), axisMax(3), axisMax(11), axisMax(4_300_000)]).toEqual([2, 4, 20, 6_000_000]);
  });
});

describe("compactNumber", () => {
  it("shortens axis labels the Vietnamese way", () => {
    expect([0, 950, 2_000, 1_500_000, 3_000_000_000].map(compactNumber)).toEqual(["0", "950", "2k", "1,5tr", "3tỷ"]);
  });
});
