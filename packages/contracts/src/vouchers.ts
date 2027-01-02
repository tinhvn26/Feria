import type { Page } from './common.js';

/** AMOUNT takes `value` đồng off; PERCENT takes `value`% off, up to maxDiscountAmount. */
export const VOUCHER_TYPES = ['AMOUNT', 'PERCENT'] as const;
export type VoucherType = (typeof VOUCHER_TYPES)[number];

export const VOUCHER_STATUSES = [
  'UPCOMING',
  'ACTIVE',
  'USED_UP',
  'ENDED',
  'STOPPED',
] as const;
export type VoucherStatus = (typeof VOUCHER_STATUSES)[number];

export const VOUCHER_CODE = /^[A-Z0-9]{3,20}$/;
export const MAX_VOUCHER_QUANTITY = 1_000_000;
export const MAX_OPEN_VOUCHERS = 20;

/**
 * GET /vouchers?shopIds= and GET /vouchers/mine?shopIds=: what can be used right now. The second
 * leaves out the ones the signed-in buyer has already used.
 */
export interface Voucher {
  id: string;
  shopId: string;
  code: string;
  type: VoucherType;
  value: number;
  /** Null for AMOUNT. */
  maxDiscountAmount: number | null;
  /** The goods money an order needs before the voucher works. */
  minGoodsAmount: number;
  endsAt: string;
}

/** A voucher as its shop sees it. */
export interface ShopVoucher extends Voucher {
  /** How many orders may use it. */
  quantity: number;
  /** Orders that use it now; a cancelled or returned one gives its use back. */
  used: number;
  startsAt: string;
  createdAt: string;
  status: VoucherStatus;
}

/** GET /seller/shops/:shopId/vouchers. */
export type ShopVoucherPage = Page<ShopVoucher>;
