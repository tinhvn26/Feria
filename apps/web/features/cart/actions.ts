"use server";

import type { Cart, Quote } from "@feria/contracts";
import { api, callApi } from "@/shared/api/client";
import { errorMessage } from "@/shared/api/errors";
import type { QuoteFn } from "./cart";
import type { CartResult } from "./cart-store";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Input comes from the browser, so every action checks it before it reaches the API or a path.
const isVariantId = (value: unknown): value is string => typeof value === "string" && UUID.test(value);
const isLine = (line: { variantId: string; quantity: number }) => isVariantId(line?.variantId) && Number.isInteger(line.quantity) && line.quantity >= 1 && line.quantity <= 999;

/** Current prices for cart lines (POST /catalog/quote). */
export async function quoteLines(lines: Parameters<QuoteFn>[0]): ReturnType<QuoteFn> {
  if (!Array.isArray(lines) || lines.length < 1 || lines.length > 100 || !lines.every(isLine)) return { ok: false, status: 400 };

  const result = await callApi<Quote>("/catalog/quote", {
    method: "POST",
    body: { lines: lines.map(({ variantId, quantity }) => ({ variantId, quantity })) },
  });
  if (!result.ok) return { ok: false, status: result.status };
  return { ok: true, lines: result.data.lines.map(({ variantId, unitPriceAmount }) => ({ variantId, unitPriceAmount })) };
}

const INVALID: CartResult = { ok: false, error: "Sản phẩm hoặc số lượng không hợp lệ. Tải lại trang rồi thử lại." };

/** The signed-in buyer's cart (docs/backend/cart.md): every call answers with all of it. */
async function accountCart(path: string, options?: Parameters<typeof api>[1]): Promise<CartResult> {
  const result = await api<Cart>(path, options);
  if (result.ok) return { ok: true, lines: result.data.lines };
  const ownSentence = [404, 409].includes(result.status) ? result.message : undefined;
  return { ok: false, error: ownSentence ?? errorMessage(result) };
}

export async function loadCart(): Promise<CartResult> {
  return accountCart("/cart");
}

export async function addToCart(variantId: string, quantity: number): Promise<CartResult> {
  if (!isLine({ variantId, quantity })) return INVALID;
  return accountCart("/cart/items", { method: "POST", body: { variantId, quantity } });
}

export async function setCartQuantity(variantId: string, quantity: number): Promise<CartResult> {
  if (!isLine({ variantId, quantity })) return INVALID;
  return accountCart(`/cart/items/${variantId}`, { method: "PATCH", body: { quantity } });
}

export async function removeFromCart(variantId: string): Promise<CartResult> {
  if (!isVariantId(variantId)) return INVALID;
  return accountCart(`/cart/items/${variantId}`, { method: "DELETE" });
}

/** Lines damaged in the browser are left out: one of them must not keep the rest from being merged. */
export async function mergeCart(lines: { variantId: string; quantity: number }[]): Promise<CartResult> {
  const good = Array.isArray(lines) ? lines.filter(isLine).map(({ variantId, quantity }) => ({ variantId, quantity })) : [];
  return good.length ? accountCart("/cart/merge", { method: "POST", body: { lines: good } }) : accountCart("/cart");
}
