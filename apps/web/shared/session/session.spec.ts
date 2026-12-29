import { beforeEach, describe, expect, it, vi } from "vitest";

const { apiMock, hasCookie, hasRefreshCookie } = vi.hoisted(() => ({ apiMock: vi.fn(), hasCookie: { value: true }, hasRefreshCookie: { value: true } }));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ has: (name: string) => (name === "mp_rt" ? hasRefreshCookie.value : hasCookie.value) }) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));
vi.mock("@/shared/api/client", () => ({ api: apiMock }));

const { hasSession, requireMe } = await import("./session");

describe("requireMe", () => {
  beforeEach(() => {
    apiMock.mockReset();
    hasCookie.value = true;
  });

  it("returns the user", async () => {
    apiMock.mockResolvedValue({ ok: true, status: 200, data: { id: "u1" } });
    await expect(requireMe("/account")).resolves.toEqual({ id: "u1" });
  });

  it("ends the session only on 401 or a missing cookie", async () => {
    apiMock.mockResolvedValue({ ok: false, status: 401, validation: null, retryAfter: null, code: null });
    await expect(requireMe("/account/security")).rejects.toThrow("redirect:/session-expired?next=%2Faccount%2Fsecurity");
    hasCookie.value = false;
    await expect(requireMe("/account")).rejects.toThrow("redirect:/session-expired");
  });

  describe("for an administrator", () => {
    const answer = (setupRequired: boolean, ok = true) =>
      apiMock.mockImplementation(async (path: string) => {
        if (path === "/user/me") return { ok: true, status: 200, data: { id: "u1", role: "ADMIN" } };
        return ok ? { ok, status: 200, data: { enabled: !setupRequired, setupRequired, recoveryCodesLeft: 0 } } : { ok, status: 0 };
      });

    it("leads to the setup until two-factor sign-in is on, except on the account pages", async () => {
      answer(true);
      for (const page of ["/admin", "/seller", "/checkout"]) await expect(requireMe(page)).rejects.toThrow("redirect:/account/security");
      await expect(requireMe("/account/security")).resolves.toMatchObject({ id: "u1" });
      answer(false);
      await expect(requireMe("/admin")).resolves.toMatchObject({ id: "u1" });
    });

    it("does not send anyone to the setup because the API failed to answer", async () => {
      answer(true, false);
      await expect(requireMe("/admin")).resolves.toMatchObject({ id: "u1" });
    });
  });

  it.each([0, 429, 500])("keeps the session when the API answers %i", async (status) => {
    apiMock.mockResolvedValue({ ok: false, status, validation: null, retryAfter: null, code: null });
    await expect(requireMe("/account")).rejects.toThrow(`status ${status}`);
  });
});

describe("hasSession", () => {
  beforeEach(() => {
    apiMock.mockReset();
    hasCookie.value = true;
    hasRefreshCookie.value = true;
  });

  it.each([0, 429, 500])("does not take an API that answers %i for signing out", async (status) => {
    apiMock.mockResolvedValue({ ok: false, status, validation: null, retryAfter: null, code: null });
    expect(await hasSession()).toBe(true);
  });

  it("is over once the API refuses the session", async () => {
    apiMock.mockResolvedValue({ ok: false, status: 401, validation: null, retryAfter: null, code: null });
    expect(await hasSession()).toBe(false);
  });

  it("goes by the refresh cookie when the access cookie ran out and could not be renewed", async () => {
    hasCookie.value = false;
    expect(await hasSession()).toBe(true);
    hasRefreshCookie.value = false;
    expect(await hasSession()).toBe(false);
  });
});
