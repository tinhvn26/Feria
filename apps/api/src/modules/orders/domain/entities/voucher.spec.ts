import { describe, expect, it } from 'vitest';
import {
  OrderValidationError,
  OrderVoucherError,
} from '../errors/order.errors.js';
import { Voucher, type NewVoucher } from './voucher.js';

const now = new Date('2027-01-02T10:00:00.000Z');
const at = (time: string) => new Date(`2027-01-${time}:00.000Z`);
const fixed: NewVoucher = {
  id: 'v1',
  shopId: 's1',
  code: 'TET20',
  type: 'AMOUNT',
  value: 20_000,
  maxDiscountAmount: null,
  minGoodsAmount: 100_000,
  quantity: 2,
  startsAt: at('02T09:00'),
  endsAt: at('31T16:59'),
};
const percent: NewVoucher = {
  ...fixed,
  type: 'PERCENT',
  value: 10,
  maxDiscountAmount: 50_000,
};

describe('voucher entity', () => {
  it('takes a fixed amount off, never more than the goods cost', () => {
    const voucher = Voucher.create(fixed, now);
    expect(voucher.discountFor(200_000)).toBe(20_000);
    expect(voucher.discountFor(15_000)).toBe(15_000);
  });

  it('takes a share of the goods off, rounded down and up to its cap', () => {
    const voucher = Voucher.create(percent, now);
    expect(voucher.discountFor(199_999)).toBe(19_999);
    expect(voucher.discountFor(500_000)).toBe(50_000);
    expect(voucher.discountFor(2_147_483_647)).toBe(50_000);
  });

  it('starts now and asks for no minimum unless told otherwise', () => {
    const voucher = Voucher.create(
      { ...fixed, minGoodsAmount: undefined, startsAt: undefined },
      now,
    );
    expect(voucher.toSnapshot()).toEqual({
      ...fixed,
      minGoodsAmount: 0,
      startsAt: now,
      stoppedAt: null,
      createdAt: now,
    });
  });

  it.each<[string, Partial<NewVoucher>]>([
    ['a short code', { code: 'AB' }],
    ['a code with other characters', { code: 'TẾT-20' }],
    ['an unknown type', { type: 'GIFT' }],
    ['a free amount', { value: 0 }],
    ['half a đồng', { value: 1.5 }],
    ['an amount the database cannot store', { value: 2_147_483_648 }],
    ['a cap on a fixed amount', { maxDiscountAmount: 1_000 }],
    ['a negative minimum', { minGoodsAmount: -1 }],
    ['no uses', { quantity: 0 }],
    ['an end before the start', { endsAt: fixed.startsAt }],
    ['an end in the past', { startsAt: at('01T00:00'), endsAt: now }],
    ['an unreadable date', { endsAt: new Date('x') }],
  ])('refuses %s', (_name, change) => {
    expect(() => Voucher.create({ ...fixed, ...change }, now)).toThrow(
      OrderValidationError,
    );
  });

  it.each<[string, Partial<NewVoucher>]>([
    ['more than everything', { value: 101 }],
    ['no cap', { maxDiscountAmount: null }],
  ])('refuses a percentage with %s', (_name, change) => {
    expect(() => Voucher.create({ ...percent, ...change }, now)).toThrow(
      OrderValidationError,
    );
  });

  it('knows whether it can be used now', () => {
    const voucher = Voucher.create(fixed, now);
    expect(voucher.statusAt(at('02T08:59'), 0)).toBe('UPCOMING');
    expect(voucher.statusAt(at('02T09:00'), 1)).toBe('ACTIVE');
    expect(voucher.statusAt(now, 2)).toBe('USED_UP');
    expect(voucher.statusAt(at('31T16:59'), 2)).toBe('ENDED');
    const stopped = voucher.stop(now);
    expect(stopped.statusAt(now, 0)).toBe('STOPPED');
    expect(stopped.stop(at('03T00:00'))).toBe(stopped);
    expect(voucher.statusAt(now, 0)).toBe('ACTIVE');
  });

  it('says why an order cannot use it', () => {
    const voucher = Voucher.create(fixed, now);
    const use = { used: 1, usedByBuyer: false, goodsAmount: 100_000, now };
    expect(() => voucher.assertUsable(use)).not.toThrow();
    const reason = (change: Partial<typeof use>, from = voucher) => {
      try {
        from.assertUsable({ ...use, ...change });
      } catch (error) {
        expect(error).toBeInstanceOf(OrderVoucherError);
        return (error as Error).message;
      }
      return null;
    };
    expect(reason({ goodsAmount: 99_999 })).toContain('100.000đ');
    expect(reason({ usedByBuyer: true })).toContain('Bạn đã dùng');
    expect(reason({ used: 2 })).toContain('hết lượt');
    expect(reason({ now: at('02T08:00') })).toContain('chưa bắt đầu');
    expect(reason({ now: at('31T17:00') })).toContain('hết hạn');
    expect(reason({}, voucher.stop(now))).toContain('ngừng');
  });
});
