import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/shared/api/client";
import { setSession } from "@/shared/session/session";
import { login } from "./actions";

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));
vi.mock("@/shared/api/client", () => ({ api: vi.fn() }));
vi.mock("@/shared/session/session", () => ({ setSession: vi.fn(), clearSession: vi.fn() }));

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries({ email: "admin@example.com", password: "secret-pass", next: "/admin", ...values })) data.set(name, value);
  return data;
}
const refuse = (status: number, code: string) =>
  vi.mocked(api).mockResolvedValue({ ok: false, status, validation: null, retryAfter: null, code });

describe("login", () => {
  beforeEach(() => vi.clearAllMocks());

  it("asks for the code, not an error, when the account uses two factors", async () => {
    refuse(401, "TWO_FACTOR_REQUIRED");
    const state = await login({}, form({}));
    expect(state).toEqual({ step: "code", values: { email: "admin@example.com" } });
    expect(JSON.stringify(state)).not.toContain("secret-pass");
    expect(vi.mocked(api).mock.calls[0][1]?.body).toEqual({ email: "admin@example.com", password: "secret-pass" });
  });

  it("sends the code along and signs in", async () => {
    const tokens = { accessToken: "a", refreshToken: "r", expiresIn: 900 };
    vi.mocked(api).mockResolvedValue({ ok: true, status: 200, data: tokens });
    await expect(login({ step: "code" }, form({ code: " 123 456 " }))).rejects.toThrow("redirect:/admin");
    expect(vi.mocked(api).mock.calls[0][1]?.body).toMatchObject({ code: "123 456" });
    expect(setSession).toHaveBeenCalledWith(tokens);
  });

  it("stays on the code after a wrong one, and starts over only when the password is wrong", async () => {
    refuse(401, "INVALID_TWO_FACTOR_CODE");
    expect(await login({}, form({ code: "000000" }))).toMatchObject({ step: "code", error: expect.stringContaining("Mã xác thực") });
    refuse(429, "TOO_MANY_TWO_FACTOR_ATTEMPTS");
    expect(await login({}, form({ code: "000000" }))).toMatchObject({ step: "code" });
    refuse(401, "INVALID_CREDENTIALS");
    expect((await login({}, form({ code: "000000" }))).step).toBeUndefined();
  });
});
