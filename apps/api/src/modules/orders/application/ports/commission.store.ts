export const COMMISSION_STORE = Symbol('COMMISSION_STORE');

/** What one shop owes for the orders delivered in one month. */
export interface MonthlyCommission {
  shopId: string;
  shopName: string;
  /** YYYY-MM in Vietnam. */
  month: string;
  orders: number;
  goodsAmount: number;
  commissionAmount: number;
  collectedAt: Date | null;
}

export interface CommissionFilter {
  shopId?: string;
  month?: string;
  /** Months earlier than this one. */
  before?: string;
  /** This month and later ones. */
  from?: string;
  collected?: boolean;
}

export interface CommissionPaymentRecord {
  shopId: string;
  month: string;
  amount: number;
  collectedBy: string;
  collectedAt: Date;
}

export interface CommissionStore {
  /** Newest month first, then the largest commission. */
  list(
    filter: CommissionFilter,
    page: number,
    limit: number,
  ): Promise<{ items: MonthlyCommission[]; total: number }>;
  amount(filter: CommissionFilter): Promise<number>;
  /** Keeps the first payment when the month already has one. */
  collect(payment: CommissionPaymentRecord): Promise<void>;
}
