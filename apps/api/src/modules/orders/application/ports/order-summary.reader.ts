import type { OrderStatus } from '../../domain/entities/order.js';

export const ORDER_SUMMARY = Symbol('ORDER_SUMMARY');

export interface DailyOrders {
  /** YYYY-MM-DD in Vietnam. */
  date: string;
  placed: number;
  delivered: number;
  revenueAmount: number;
}

export interface OrderSummaryReader {
  /** Days without any order are left out. Without a shop, counts every order. */
  daily(since: Date, shopId?: string): Promise<DailyOrders[]>;
  countByStatus(
    shopId?: string,
  ): Promise<Partial<Record<OrderStatus, number>>>;
}
