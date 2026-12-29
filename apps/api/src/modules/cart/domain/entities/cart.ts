import {
  CartFullError,
  CartItemNotFoundError,
  CartValidationError,
} from '../errors/cart.errors.js';

export const MAX_CART_LINES = 100;
export const MAX_LINE_QUANTITY = 999;

export interface CartItem {
  variantId: string;
  quantity: number;
  addedUnitPriceAmount: number;
}

export interface CartLine extends CartItem {
  addedAt: Date;
}

function put(lines: CartLine[], item: CartItem, now: Date): CartLine[] {
  const existing = lines.find((line) => line.variantId === item.variantId);
  if (existing)
    return lines.map((line) =>
      line === existing ? { ...item, addedAt: line.addedAt } : line,
    );
  if (lines.length >= MAX_CART_LINES) throw new CartFullError();
  return [...lines, { ...item, addedAt: now }];
}

function checkQuantity(quantity: number): void {
  if (
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > MAX_LINE_QUANTITY
  )
    throw new CartValidationError(
      `Số lượng phải là số nguyên từ 1 đến ${MAX_LINE_QUANTITY}`,
    );
}

export function addItem(
  lines: CartLine[],
  item: CartItem,
  now: Date,
): CartLine[] {
  checkQuantity(item.quantity);
  const current = lines.find((line) => line.variantId === item.variantId);
  const quantity = Math.min(
    MAX_LINE_QUANTITY,
    (current?.quantity ?? 0) + item.quantity,
  );
  return put(lines, { ...item, quantity }, now);
}

export function changeQuantity(
  lines: CartLine[],
  variantId: string,
  quantity: number,
): CartLine[] {
  checkQuantity(quantity);
  if (!lines.some((line) => line.variantId === variantId))
    throw new CartItemNotFoundError();
  return lines.map((line) =>
    line.variantId === variantId ? { ...line, quantity } : line,
  );
}

export function removeItem(lines: CartLine[], variantId: string): CartLine[] {
  return lines.filter((line) => line.variantId !== variantId);
}

export function mergeItems(
  lines: CartLine[],
  items: CartItem[],
  now: Date,
): CartLine[] {
  return items.reduce((merged, item, index) => {
    checkQuantity(item.quantity);
    const known = merged.some((line) => line.variantId === item.variantId);
    if (!known && merged.length >= MAX_CART_LINES) return merged;
    return put(merged, item, new Date(now.getTime() + index));
  }, lines);
}
