import {
  OrderValidationError,
  OrderVoucherError,
} from '../errors/order.errors.js';
import { int } from '../policies/order-input.policy.js';
import { MAX_ORDER_AMOUNT } from './order.js';

export type VoucherType = 'AMOUNT' | 'PERCENT';
export type VoucherStatus =
  'UPCOMING' | 'ACTIVE' | 'USED_UP' | 'ENDED' | 'STOPPED';

export interface VoucherSnapshot {
  id: string;
  shopId: string;
  code: string;
  type: VoucherType;
  /** Đồng for AMOUNT, percent for PERCENT. */
  value: number;
  maxDiscountAmount: number | null;
  minGoodsAmount: number;
  quantity: number;
  startsAt: Date;
  endsAt: Date;
  stoppedAt: Date | null;
  createdAt: Date;
}

export interface NewVoucher {
  id: string;
  shopId: string;
  code: string;
  type: string;
  value: number;
  maxDiscountAmount?: number | null;
  minGoodsAmount?: number;
  quantity: number;
  startsAt?: Date;
  endsAt: Date;
}

export const MAX_VOUCHER_QUANTITY = 1_000_000;

function fail(message: string): never {
  throw new OrderValidationError(message);
}

export class Voucher {
  private constructor(private readonly snapshot: Readonly<VoucherSnapshot>) {}

  static create(input: NewVoucher, now: Date): Voucher {
    const { id, shopId, code, type, maxDiscountAmount = null } = input;
    if (!/^[A-Z0-9]{3,20}$/.test(code))
      fail('Mã voucher gồm 3-20 chữ cái in hoa không dấu hoặc chữ số');
    if (type !== 'AMOUNT' && type !== 'PERCENT')
      return fail('type phải là AMOUNT hoặc PERCENT');
    if (type === 'AMOUNT' && maxDiscountAmount !== null)
      fail('Voucher giảm số tiền cố định không có mức giảm tối đa');
    const startsAt = input.startsAt ?? now;
    const { endsAt } = input;
    // NaN, the time of an unreadable date, fails every comparison.
    if (!(endsAt > startsAt)) fail('Ngày kết thúc phải sau ngày bắt đầu');
    if (endsAt <= now) fail('Ngày kết thúc phải ở tương lai');
    return Voucher.restore({
      id,
      shopId,
      code,
      type,
      value: int(
        input.value,
        'value',
        1,
        type === 'PERCENT' ? 100 : MAX_ORDER_AMOUNT,
      ),
      maxDiscountAmount:
        type === 'PERCENT'
          ? int(maxDiscountAmount, 'maxDiscountAmount', 1, MAX_ORDER_AMOUNT)
          : null,
      minGoodsAmount: int(
        input.minGoodsAmount ?? 0,
        'minGoodsAmount',
        0,
        MAX_ORDER_AMOUNT,
      ),
      quantity: int(input.quantity, 'quantity', 1, MAX_VOUCHER_QUANTITY),
      startsAt,
      endsAt,
      stoppedAt: null,
      createdAt: now,
    });
  }

  static restore(snapshot: VoucherSnapshot): Voucher {
    return new Voucher({ ...snapshot });
  }

  toSnapshot(): VoucherSnapshot {
    return { ...this.snapshot };
  }

  get id() {
    return this.snapshot.id;
  }
  get shopId() {
    return this.snapshot.shopId;
  }
  get code() {
    return this.snapshot.code;
  }

  discountFor(goodsAmount: number): number {
    const { type, value, maxDiscountAmount } = this.snapshot;
    return type === 'AMOUNT'
      ? Math.min(value, goodsAmount)
      : Math.min(
          Math.floor((goodsAmount * value) / 100),
          maxDiscountAmount ?? 0,
        );
  }

  statusAt(now: Date, used: number): VoucherStatus {
    const { stoppedAt, startsAt, endsAt, quantity } = this.snapshot;
    if (stoppedAt) return 'STOPPED';
    if (now >= endsAt) return 'ENDED';
    if (now < startsAt) return 'UPCOMING';
    return used >= quantity ? 'USED_UP' : 'ACTIVE';
  }

  stop(now: Date): Voucher {
    if (this.snapshot.stoppedAt) return this;
    return new Voucher({ ...this.snapshot, stoppedAt: new Date(now) });
  }

  assertUsable(use: {
    used: number;
    usedByBuyer: boolean;
    goodsAmount: number;
    now: Date;
  }): void {
    const { code, minGoodsAmount } = this.snapshot;
    if (use.usedByBuyer)
      throw new OrderVoucherError(`Bạn đã dùng voucher ${code} rồi`);
    const status = this.statusAt(use.now, use.used);
    if (status !== 'ACTIVE')
      throw new OrderVoucherError(`Voucher ${code} ${UNUSABLE[status]}`);
    if (use.goodsAmount < minGoodsAmount)
      throw new OrderVoucherError(
        `Voucher ${code} chỉ dùng cho đơn có tiền hàng từ ${minGoodsAmount.toLocaleString('vi-VN')}đ`,
      );
  }
}

const UNUSABLE: Record<Exclude<VoucherStatus, 'ACTIVE'>, string> = {
  UPCOMING: 'chưa bắt đầu',
  USED_UP: 'đã hết lượt dùng',
  ENDED: 'đã hết hạn',
  STOPPED: 'đã ngừng áp dụng',
};
