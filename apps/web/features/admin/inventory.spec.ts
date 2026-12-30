import { describe, expect, it } from "vitest";
import { overviewQuery } from "./inventory";

const shop = "0b6a2a5e-3f1c-4d2b-9a7e-5c8d1e2f3a4b";

describe("overviewQuery", () => {
  it("keeps a zero threshold", () => {
    expect(overviewQuery({ max: "0" })).toEqual({ max: 0, shop: undefined, page: 1 });
  });

  it("reads threshold, shop and page", () => {
    expect(overviewQuery({ max: "5", shop, page: "3" })).toEqual({ max: 5, shop, page: 3 });
  });

  it.each(["abc", "-1", "1.5", "", "1000000001"])("drops the threshold %j", (max) => {
    expect(overviewQuery({ max }).max).toBeUndefined();
  });

  it("drops a shop that is not a UUID, so the API never answers 400", () => {
    expect(overviewQuery({ shop: "not-a-uuid" }).shop).toBeUndefined();
    expect(overviewQuery({ shop: [shop, shop] }).shop).toBeUndefined();
  });

  it("clamps the page like the other admin lists", () => {
    expect(overviewQuery({ page: "-2" }).page).toBe(1);
    expect(overviewQuery({ page: "99999" }).page).toBe(500);
  });
});
