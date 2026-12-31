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
  /** Days without any order are left out. */
  daily(since: Date): Promise<DailyOrders[]>;
  countByStatus(): Promise<Partial<Record<OrderStatus, number>>>;
}
