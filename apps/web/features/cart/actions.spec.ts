import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/shared/api/client";
import { addToCart, loadCart, mergeCart, removeFromCart, setCartQuantity } from "./actions";

vi.mock("@/shared/api/client", () => ({ api: vi.fn(), callApi: vi.fn() }));

const A = "0b8e6c1e-6a1f-4c3e-9a52-0d8f6a1b2c3d";
const refusal = (status: number, extra = {}) => ({ ok: false as const, status, validation: null, retryAfter: null, code: null, ...extra });

describe("cart actions", () => {
  beforeEach(() => {
    vi.mocked(api).mockReset().mockResolvedValue({ ok: true, status: 200, data: { lines: [] } });
  });

  it("asks the API for each change to the signed-in buyer's cart", async () => {
    expect(await loadCart()).toEqual({ ok: true, lines: [] });
    await addToCart(A, 2);
    await setCartQuantity(A, 3);
    await removeFromCart(A);
    await mergeCart([{ variantId: A, quantity: 4 }]);
    expect(vi.mocked(api).mock.calls).toEqual([
      ["/cart", undefined],
      ["/cart/items", { method: "POST", body: { variantId: A, quantity: 2 } }],
      [`/cart/items/${A}`, { method: "PATCH", body: { quantity: 3 } }],
      [`/cart/items/${A}`, { method: "DELETE" }],
      ["/cart/merge", { method: "POST", body: { lines: [{ variantId: A, quantity: 4 }] } }],
    ]);
  });

  it("never puts anything but a variant id in the path", async () => {
    const path = "../user/me" as string;
    for (const result of [await addToCart(path, 1), await setCartQuantity(path, 1), await removeFromCart(path), await setCartQuantity(A, 0), await addToCart(A, 1.5)])
      expect(result).toMatchObject({ ok: false, error: expect.stringContaining("không hợp lệ") });
    expect(api).not.toHaveBeenCalled();
  });

  it("merges the good lines of a damaged browser cart, and just loads the cart when none is good", async () => {
    await mergeCart([{ variantId: "bogus", quantity: 1 }, { variantId: A, quantity: 1 }]);
    await mergeCart([{ variantId: "bogus", quantity: 1 }]);
    expect(vi.mocked(api).mock.calls).toEqual([
      ["/cart/merge", { method: "POST", body: { lines: [{ variantId: A, quantity: 1 }] } }],
      ["/cart", undefined],
    ]);
  });

  it("passes on the API's own sentence for a refusal, and a plain one for anything else", async () => {
    vi.mocked(api).mockResolvedValueOnce(refusal(409, { code: "CART_FULL", message: "Giỏ hàng đã đầy" }));
    expect(await addToCart(A, 1)).toEqual({ ok: false, error: "Giỏ hàng đã đầy" });
    vi.mocked(api).mockResolvedValueOnce(refusal(401, { message: "Unauthorized" }));
    expect(await loadCart()).toEqual({ ok: false, error: "Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại." });
    vi.mocked(api).mockResolvedValueOnce(refusal(500, { message: "Internal server error" }));
    expect(await loadCart()).toEqual({ ok: false, error: "Có lỗi, vui lòng thử lại." });
  });
});
