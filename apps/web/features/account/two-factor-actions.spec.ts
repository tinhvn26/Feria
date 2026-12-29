import { refresh } from "next/cache";
import { beforeEach, expect, it, vi } from "vitest";
import { api } from "@/shared/api/client";
import { enableTwoFactor } from "./two-factor-actions";

vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/shared/api/client", () => ({ api: vi.fn() }));

beforeEach(() => vi.clearAllMocks());

const form = new FormData();
form.set("code", "123456");

it("hands over the recovery codes and lets the page learn that two-factor sign-in is on", async () => {
  vi.mocked(api).mockResolvedValue({ ok: true, status: 200, data: { recoveryCodes: ["AAAA-BBBB-CCCC-DDDD"] } });
  expect(await enableTwoFactor({}, form)).toEqual({ recoveryCodes: ["AAAA-BBBB-CCCC-DDDD"] });
  expect(refresh).toHaveBeenCalledOnce();
});

it("changes nothing after a wrong code", async () => {
  vi.mocked(api).mockResolvedValue({ ok: false, status: 401, validation: null, retryAfter: null, code: "INVALID_TWO_FACTOR_CODE" });
  expect(await enableTwoFactor({}, form)).toEqual({ error: expect.stringContaining("Mã xác thực") });
  expect(refresh).not.toHaveBeenCalled();
});
