import { describe, expect, it } from 'vitest';
import {
  InsufficientStockError,
  InventoryValidationError,
} from '../errors/inventory.errors.js';
import { Stock } from './stock.js';

const now = new Date('2026-11-22T00:00:00.000Z');
const empty = Stock.create({
  id: 's1',
  warehouseId: 'w1',
  variantId: 'v1',
  now,
});

describe('Stock', () => {
  it('reserves, releases and ships while keeping reserved within on-hand', () => {
    let stock = empty.receive(10, now).reserve(7, now);
    expect(stock.available).toBe(3);
    stock = stock.ship(4, now);
    expect(stock).toMatchObject({ onHand: 6, reserved: 3 });
    stock = stock.release(3, now);
    expect(stock).toMatchObject({ onHand: 6, reserved: 0 });
  });

  it('rejects reserving more than is available', () => {
    const stock = empty.receive(5, now).reserve(5, now);
    expect(() => stock.reserve(1, now)).toThrow(InsufficientStockError);
  });

  it('never adjusts on-hand below reserved units', () => {
    const stock = empty.receive(5, now).reserve(3, now);
    expect(stock.adjust(-2, now).onHand).toBe(3);
    expect(() => stock.adjust(-3, now)).toThrow(InsufficientStockError);
  });

  it.each([0, -1, 1.5, Number.NaN])(
    'rejects invalid quantity %s',
    (quantity) => {
      expect(() => empty.receive(quantity, now)).toThrow(
        InventoryValidationError,
      );
    },
  );

  it('rejects a zero adjustment and releasing units that are not reserved', () => {
    expect(() => empty.adjust(0, now)).toThrow(InventoryValidationError);
    expect(() => empty.receive(2, now).release(1, now)).toThrow(
      InsufficientStockError,
    );
  });

  it('changes only through its methods, and leaves the previous stock as it was', () => {
    const stock = empty.receive(5, now);
    stock.toSnapshot().onHand = 99;
    expect(stock.onHand).toBe(5);
    expect(empty.onHand).toBe(0);
    // @ts-expect-error A copy with other quantities is not a Stock.
    const forged: Stock = { ...stock.toSnapshot(), onHand: 99 };
    expect(forged).not.toBeInstanceOf(Stock);
  });
});
