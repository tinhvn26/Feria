import { describe, expect, it } from 'vitest';
import {
  CartFullError,
  CartItemNotFoundError,
  CartValidationError,
} from '../errors/cart.errors.js';
import {
  addItem,
  changeQuantity,
  mergeItems,
  removeItem,
  type CartLine,
} from './cart.js';

const before = new Date('2026-12-20T00:00:00.000Z');
const now = new Date('2026-12-24T00:00:00.000Z');
const line = (variantId: string, quantity = 1): CartLine => ({
  variantId,
  quantity,
  addedUnitPriceAmount: 100,
  addedAt: before,
});
const item = (variantId: string, quantity: number, price = 100) => ({
  variantId,
  quantity,
  addedUnitPriceAmount: price,
});
const full = () => Array.from({ length: 100 }, (_, i) => line(`v${i}`));
const quantities = (lines: CartLine[]) =>
  Object.fromEntries(lines.map((l) => [l.variantId, l.quantity]));

describe('addItem', () => {
  it('appends a new variant', () => {
    expect(addItem([line('a')], item('b', 3, 250), now)).toEqual([
      line('a'),
      { ...item('b', 3, 250), addedAt: now },
    ]);
  });

  it('adds to a line already in the cart and keeps its place, with the price of today', () => {
    expect(addItem([line('a', 2), line('b')], item('a', 3, 150), now)).toEqual([
      { ...item('a', 5, 150), addedAt: before },
      line('b'),
    ]);
  });

  it('stops at 999 of one variant', () => {
    expect(quantities(addItem([line('a', 998)], item('a', 5), now))).toEqual({
      a: 999,
    });
  });

  it('refuses a 101st variant but still adds to one of the 100', () => {
    expect(() => addItem(full(), item('new', 1), now)).toThrow(CartFullError);
    expect(quantities(addItem(full(), item('v5', 1), now)).v5).toBe(2);
  });

  it.each([0, -1, 1.5, 1000, Number.NaN])('refuses a quantity of %s', (n) => {
    expect(() => addItem([], item('a', n), now)).toThrow(CartValidationError);
  });
});

describe('changeQuantity', () => {
  it('sets the quantity and leaves the other lines alone', () => {
    const other = line('b');
    const lines = changeQuantity([line('a', 2), other], 'a', 7);
    expect(quantities(lines)).toEqual({ a: 7, b: 1 });
    expect(lines[1]).toBe(other);
  });

  it('refuses a variant that is not in the cart, and a bad quantity', () => {
    expect(() => changeQuantity([line('a')], 'b', 1)).toThrow(
      CartItemNotFoundError,
    );
    expect(() => changeQuantity([line('a')], 'a', 0)).toThrow(
      CartValidationError,
    );
  });
});

describe('removeItem', () => {
  it('takes the line out, and does nothing when it is not there', () => {
    expect(removeItem([line('a'), line('b')], 'a')).toEqual([line('b')]);
    expect(removeItem([line('b')], 'a')).toEqual([line('b')]);
  });
});

describe('mergeItems', () => {
  const guest = [item('b', 4), item('c', 2)];

  it('lets the quantities chosen as a guest win and keeps the rest of the cart', () => {
    const merged = mergeItems([line('a', 5), line('b', 9)], guest, now);
    expect(quantities(merged)).toEqual({ a: 5, b: 4, c: 2 });
  });

  it('gives the same cart when the same lines arrive twice', () => {
    const once = mergeItems([line('a')], guest, now);
    expect(quantities(mergeItems(once, guest, now))).toEqual(quantities(once));
  });

  it('keeps the order in which the guest added the lines', () => {
    const [b, c] = mergeItems([], guest, now);
    expect(b.addedAt < c.addedAt).toBe(true);
  });

  it('fills up to 100 lines and skips the rest', () => {
    const merged = mergeItems(full().slice(1), guest, now);
    expect(merged).toHaveLength(100);
    expect(quantities(merged)).toMatchObject({ b: 4 });
    expect(quantities(merged)).not.toHaveProperty('c');
  });
});
