import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime, formatMonth } from "./date";

describe("dates", () => {
  it("shows Vietnamese time whatever the server's time zone is", () => {
    // 17:30 UTC on 30 November is already half past midnight on 1 December in Vietnam.
    const instant = "2026-11-30T17:30:00.000Z";
    expect(formatDateTime(instant)).toBe("00:30 1/12/26");
    expect(formatDate(instant)).toBe("1/12/26");
    expect(formatMonth(instant)).toBe("tháng 12, 2026");
  });
});
