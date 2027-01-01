import { describe, expect, it } from "vitest";
import type { CartLine } from "@feria/contracts";
import type { ApiFailure } from "@/shared/api/errors";
import { checkoutKey, goodsAmount, shippingFee, startsNewCheckout } from "./checkout";

const fail = (status: number, code: string | null = null): ApiFailure => ({ ok: false, status, code, validation: null, retryAfter: null });

const line = (variantId: string, quantity = 1) => ({ variantId, quantity }) as CartLine;

describe("checkoutKey", () => {
  const lines = [line("A", 2), line("B", 1)];

  it("keeps the key while the cart is the same, in any order", () => {
    const first = checkoutKey(lines, null, () => "k1");
    expect(first.key).toBe("k1");
    expect(checkoutKey([...lines].reverse(), first, () => "k2").key).toBe("k1");
  });

  it("issues a new key when the cart changes", () => {
    const first = checkoutKey(lines, null, () => "k1");
    expect(checkoutKey([line("A", 3), line("B", 1)], first, () => "k2").key).toBe("k2");
    expect(checkoutKey([line("A", 2)], first, () => "k3").key).toBe("k3");
  });
});

describe("goodsAmount and shippingFee", () => {
  const priced = (unitPriceAmount: number, quantity: number) => ({ unitPriceAmount, quantity }) as CartLine;

  it("charges each order the same fee until its goods reach 500.000đ", () => {
    expect(goodsAmount([priced(100_000, 2), priced(50_000, 1)])).toBe(250_000);
    expect(shippingFee(goodsAmount([priced(499_999, 1)]))).toBe(30_000);
    expect(shippingFee(goodsAmount([priced(250_000, 2)]))).toBe(0);
  });
});

describe("startsNewCheckout", () => {
  it("starts over only when the API certainly created nothing", () => {
    expect(startsNewCheckout(fail(409, "ORDER_PRICE_CHANGED"))).toBe(true);
    expect(startsNewCheckout(fail(409, "ORDER_OUT_OF_STOCK"))).toBe(true);
    expect(startsNewCheckout(fail(409, "ORDER_ITEM_UNAVAILABLE"))).toBe(true);
    expect(startsNewCheckout(fail(400))).toBe(true);
  });

  it("keeps the key when the order may already exist, so a retry cannot duplicate it", () => {
    expect(startsNewCheckout(fail(0))).toBe(false);
    expect(startsNewCheckout(fail(500))).toBe(false);
    expect(startsNewCheckout(fail(429))).toBe(false);
    expect(startsNewCheckout(fail(409, "ORDER_VERSION_CONFLICT"))).toBe(false);
    expect(startsNewCheckout(fail(409, "ORDER_IDEMPOTENCY_CONFLICT"))).toBe(false);
  });
});
