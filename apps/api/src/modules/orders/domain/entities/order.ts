import {
  OrderStateError,
  OrderValidationError,
} from '../errors/order.errors.js';
import { commission } from '../policies/commission.policy.js';
import { shippingFee } from '../policies/shipping-fee.policy.js';
import type { Voucher } from './voucher.js';

export type OrderStatus =
  'PLACED' | 'CONFIRMED' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED' | 'RETURNED';
export type OrderCanceller = 'BUYER' | 'SELLER' | 'ADMIN' | 'SYSTEM';

export interface ShippingAddress {
  recipientName: string;
  phoneNumber: string;
  addressLine: string;
}

export interface OrderLine {
  variantId: string;
  productId: string;
  productName: string;
  variantName: string;
  sku: string;
  imageUrl: string | null;
  quantity: number;
  unitPriceAmount: number;
  lineTotalAmount: number;
  productVersion: number;
}

export interface OrderSnapshot {
  id: string;
  checkoutId: string;
  buyerId: string;
  shopId: string | null;
  status: OrderStatus;
  reservationId: string;
  lines: OrderLine[];
  subtotalAmount: number;
  discountAmount: number;
  voucherId: string | null;
  voucherCode: string | null;
  shippingFeeAmount: number;
  commissionAmount: number;
  currency: 'VND';
  shippingAddress: ShippingAddress;
  note: string | null;
  cancelReason: string | null;
  cancelledBy: OrderCanceller | null;
  returnReason: string | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
  confirmedAt: Date | null;
  shippedAt: Date | null;
  deliveredAt: Date | null;
  cancelledAt: Date | null;
  returnedAt: Date | null;
}

export const MAX_ORDER_AMOUNT = 2_147_483_647;

function copy(snapshot: OrderSnapshot): OrderSnapshot {
  return {
    ...snapshot,
    lines: snapshot.lines.map((line) => ({ ...line })),
    shippingAddress: { ...snapshot.shippingAddress },
  };
}

export class Order {
  private constructor(private readonly snapshot: Readonly<OrderSnapshot>) {}

  static place(input: {
    id: string;
    checkoutId: string;
    buyerId: string;
    shopId: string | null;
    reservationId: string;
    lines: OrderLine[];
    shippingAddress: ShippingAddress;
    note: string | null;
    voucher?: Voucher;
    now: Date;
  }): Order {
    const { now, voucher, ...rest } = input;
    if (rest.lines.length === 0)
      throw new OrderValidationError('Đơn hàng phải có ít nhất một dòng');
    const subtotalAmount = rest.lines.reduce(
      (sum, line) => sum + line.lineTotalAmount,
      0,
    );
    // Amounts are stored as 32-bit integers.
    if (subtotalAmount > MAX_ORDER_AMOUNT)
      throw new OrderValidationError(
        'Tổng tiền đơn hàng vượt quá mức cho phép; hãy chia thành nhiều đơn',
      );
    if (voucher && voucher.shopId !== rest.shopId)
      throw new OrderValidationError('Voucher không thuộc shop của đơn hàng');
    const discountAmount = voucher?.discountFor(subtotalAmount) ?? 0;
    return Order.restore({
      ...rest,
      status: 'PLACED',
      subtotalAmount,
      discountAmount,
      voucherId: voucher?.id ?? null,
      voucherCode: voucher?.code ?? null,
      shippingFeeAmount: shippingFee(subtotalAmount),
      commissionAmount:
        rest.shopId === null ? 0 : commission(subtotalAmount - discountAmount),
      currency: 'VND',
      cancelReason: null,
      cancelledBy: null,
      returnReason: null,
      version: 0,
      createdAt: new Date(now),
      updatedAt: new Date(now),
      confirmedAt: null,
      shippedAt: null,
      deliveredAt: null,
      cancelledAt: null,
      returnedAt: null,
    });
  }

  static restore(snapshot: OrderSnapshot): Order {
    return new Order(copy(snapshot));
  }

  toSnapshot(): OrderSnapshot {
    return copy(this.snapshot);
  }

  get id() {
    return this.snapshot.id;
  }
  get buyerId() {
    return this.snapshot.buyerId;
  }
  get shopId() {
    return this.snapshot.shopId;
  }
  get status() {
    return this.snapshot.status;
  }
  get reservationId() {
    return this.snapshot.reservationId;
  }
  get lines(): readonly Readonly<OrderLine>[] {
    return this.snapshot.lines;
  }
  get version() {
    return this.snapshot.version;
  }

  confirm(now: Date): Order {
    return this.advance('PLACED', 'CONFIRMED', 'confirmedAt', now);
  }

  ship(now: Date): Order {
    return this.advance('CONFIRMED', 'SHIPPED', 'shippedAt', now);
  }

  deliver(now: Date): Order {
    return this.advance('SHIPPED', 'DELIVERED', 'deliveredAt', now);
  }

  takeBack(reason: string, now: Date): Order {
    if (this.status === 'RETURNED') return this;
    if (this.status !== 'SHIPPED')
      throw new OrderStateError('Chỉ đơn đang giao mới nhận lại hàng được');
    return new Order({
      ...this.snapshot,
      status: 'RETURNED',
      returnReason: reason,
      returnedAt: new Date(now),
      updatedAt: new Date(now),
    });
  }

  cancel(by: OrderCanceller, reason: string | null, now: Date): Order {
    if (this.status === 'CANCELLED') return this;
    const allowed =
      this.status === 'PLACED' ||
      (this.status === 'CONFIRMED' && by !== 'BUYER');
    if (!allowed)
      throw new OrderStateError(
        `Đơn hàng ở trạng thái ${this.status} không thể bị huỷ bởi ${by}`,
      );
    return new Order({
      ...this.snapshot,
      status: 'CANCELLED',
      cancelledBy: by,
      cancelReason: reason,
      cancelledAt: new Date(now),
      updatedAt: new Date(now),
    });
  }

  private advance(
    from: OrderStatus,
    to: OrderStatus,
    stamp: 'confirmedAt' | 'shippedAt' | 'deliveredAt',
    now: Date,
  ): Order {
    if (this.status === to) return this;
    if (this.status !== from)
      throw new OrderStateError(
        `Chỉ đơn hàng ở trạng thái ${from} mới chuyển được sang ${to}`,
      );
    return new Order({
      ...this.snapshot,
      status: to,
      [stamp]: new Date(now),
      updatedAt: new Date(now),
    });
  }
}
