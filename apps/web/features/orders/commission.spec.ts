import { describe, expect, it } from "vitest";
import { commissionQuery, monthText } from "./commission";

describe("commissionQuery", () => {
  it("keeps a known status and a sane page, and drops the rest", () => {
    expect(commissionQuery({ status: "OPEN", page: "3" })).toEqual({ status: "OPEN", page: 3 });
    for (const raw of [{}, { status: "LATE", page: "0" }, { status: ["DUE", "OPEN"], page: "x" }]) expect(commissionQuery(raw)).toEqual({ status: undefined, page: 1 });
  });
});

describe("monthText", () => {
  it("writes the month the Vietnamese way", () => {
    expect(monthText("2027-01")).toBe("01/2027");
  });
});
