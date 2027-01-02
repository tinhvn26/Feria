import { describe, expect, it } from 'vitest';
import {
  OrderStateError,
  OrderValidationError,
} from '../errors/order.errors.js';
import { MAX_ORDER_AMOUNT, Order, type OrderLine } from './order.js';
import { Voucher } from './voucher.js';

const now = new Date('2026-11-28T10:00:00.000Z');
const later = new Date('2026-11-28T11:00:00.000Z');
const line = (quantity: number, unit: number): OrderLine => ({
  variantId: `v${unit}`,
  productId: 'p1',
  productName: 'Ao',
  variantName: 'M',
  sku: `SKU${unit}`,
  imageUrl: null,
  quantity,
  unitPriceAmount: unit,
  lineTotalAmount: quantity * unit,
  productVersion: 1,
});
const placed = () =>
  Order.place({
    id: 'o1',
    checkoutId: 'c1',
    buyerId: 'b1',
    shopId: 's1',
    reservationId: 'r1',
    lines: [line(2, 150000), line(1, 5000)],
    shippingAddress: {
      recipientName: 'An',
      phoneNumber: '0912345678',
      addressLine: '1 Le Loi',
    },
    note: null,
    now,
  });

describe('order entity', () => {
  it('places an order with the line total as subtotal', () => {
    expect(placed().toSnapshot()).toMatchObject({
      subtotalAmount: 305000,
      shippingFeeAmount: 30000,
      commissionAmount: 15250,
      status: 'PLACED',
      version: 0,
      confirmedAt: null,
      shippedAt: null,
      deliveredAt: null,
      cancelledAt: null,
    });
  });

  it("takes no commission on the platform's own goods", () => {
    const { lines, shippingAddress } = placed().toSnapshot();
    const order = Order.place({
      id: 'o2',
      checkoutId: 'c1',
      buyerId: 'b1',
      shopId: null,
      reservationId: 'r2',
      lines,
      shippingAddress,
      note: null,
      now,
    });
    expect(order.toSnapshot().commissionAmount).toBe(0);
  });

  it("takes the shop's voucher off the goods and off what its commission counts", () => {
    const { lines: _lines, ...order } = placed().toSnapshot();
    const voucher = Voucher.create(
      {
        id: 'voucher-1',
        shopId: 's1',
        code: 'TET20',
        type: 'AMOUNT',
        value: 20_000,
        quantity: 1,
        endsAt: later,
      },
      now,
    );
    const place = (goods: number, by = voucher) =>
      Order.place({
        ...order,
        lines: [line(1, goods)],
        voucher: by,
        now,
      }).toSnapshot();
    expect(place(200_000)).toMatchObject({
      subtotalAmount: 200_000,
      discountAmount: 20_000,
      commissionAmount: 9_000,
      shippingFeeAmount: 30_000,
      voucherId: 'voucher-1',
      voucherCode: 'TET20',
    });
    // Free shipping looks at the goods before the voucher.
    expect(place(500_000)).toMatchObject({ shippingFeeAmount: 0 });
    expect(placed().toSnapshot()).toMatchObject({
      discountAmount: 0,
      voucherId: null,
      voucherCode: null,
    });
    const elsewhere = Voucher.restore({
      ...voucher.toSnapshot(),
      shopId: 's2',
    });
    expect(() => place(200_000, elsewhere)).toThrow(OrderValidationError);
  });

  it('rejects a total the database cannot store', () => {
    const place = (lines: OrderLine[]) =>
      Order.place({
        id: 'o1',
        checkoutId: 'c1',
        buyerId: 'b1',
        shopId: 's1',
        reservationId: 'r1',
        lines,
        shippingAddress: {
          recipientName: 'An',
          phoneNumber: '0912345678',
          addressLine: '1 Le Loi',
        },
        note: null,
        now,
      });
    expect(place([line(1, MAX_ORDER_AMOUNT)]).toSnapshot()).toMatchObject({
      subtotalAmount: MAX_ORDER_AMOUNT,
      shippingFeeAmount: 0,
    });
    expect(() => place([line(1, MAX_ORDER_AMOUNT), line(1, 1)])).toThrow(
      OrderValidationError,
    );
    expect(() => place([line(999, 2_200_000)])).toThrow(OrderValidationError);
  });

  it('walks the happy path', () => {
    const delivered = placed().confirm(later).ship(later).deliver(later);
    expect(delivered.toSnapshot()).toMatchObject({
      status: 'DELIVERED',
      confirmedAt: later,
      shippedAt: later,
      deliveredAt: later,
      version: 0,
    });
  });

  it('repeating a transition is a no-op', () => {
    const confirmed = placed().confirm(later);
    expect(confirmed.confirm(later)).toBe(confirmed);
    const cancelled = placed().cancel('BUYER', null, later);
    expect(cancelled.cancel('BUYER', null, later)).toBe(cancelled);
  });

  it('rejects invalid transitions', () => {
    const order = placed();
    const confirmed = order.confirm(later);
    const shipped = confirmed.ship(later);
    const cancelled = order.cancel('BUYER', null, later);
    expect(() => order.ship(later)).toThrow(OrderStateError);
    expect(() => confirmed.deliver(later)).toThrow(OrderStateError);
    expect(() => shipped.cancel('SELLER', null, later)).toThrow(
      OrderStateError,
    );
    expect(() => cancelled.confirm(later)).toThrow(OrderStateError);
  });

  it('lets only sellers and admins cancel a confirmed order', () => {
    const confirmed = placed().confirm(later);
    expect(() => confirmed.cancel('BUYER', null, later)).toThrow(
      OrderStateError,
    );
    const cancelled = confirmed.cancel('SELLER', 'out of stock', later);
    expect(cancelled.toSnapshot()).toMatchObject({
      status: 'CANCELLED',
      cancelledBy: 'SELLER',
      cancelReason: 'out of stock',
    });
  });

  it('comes back only while on its way, and stays closed', () => {
    const shipped = placed().confirm(later).ship(later);
    const returned = shipped.takeBack('Khách không nghe máy', later);
    expect(returned.toSnapshot()).toMatchObject({
      status: 'RETURNED',
      returnReason: 'Khách không nghe máy',
      returnedAt: later,
      deliveredAt: null,
      cancelledBy: null,
    });
    expect(returned.takeBack('Lý do khác', later)).toBe(returned);
    expect(() => returned.deliver(later)).toThrow(OrderStateError);
    expect(() => returned.cancel('ADMIN', 'x', later)).toThrow(OrderStateError);
    for (const order of [
      placed(),
      placed().confirm(later),
      shipped.deliver(later),
      placed().cancel('BUYER', null, later),
    ])
      expect(() => order.takeBack('x', later)).toThrow(OrderStateError);
  });

  it('changes only through its methods, and leaves the previous order as it was', () => {
    const order = placed();
    order.confirm(later);
    order.toSnapshot().lines[0].quantity = 99;
    expect(order.status).toBe('PLACED');
    expect(order.lines[0].quantity).toBe(2);
    // @ts-expect-error A copy with another status is not an Order.
    const forged: Order = { ...order.toSnapshot(), status: 'DELIVERED' };
    expect(forged).not.toBeInstanceOf(Order);
  });
});
