import { OrderAccessDeniedError } from '../../domain/errors/order.errors.js';
import { summaryDays } from '../../domain/policies/summary-days.policy.js';
import type { OrderActor } from '../ports/order-unit-of-work.js';
import type { OrderSummaryReader } from '../ports/order-summary.reader.js';

export class OrderSummaryService {
  constructor(
    private readonly reader: OrderSummaryReader,
    private readonly clock: { now(): Date },
  ) {}

  async summary(days: unknown, actor: OrderActor) {
    if (actor.role !== 'ADMIN') throw new OrderAccessDeniedError();
    const { since, dates } = summaryDays(days, this.clock.now());
    const [daily, counts] = await Promise.all([
      this.reader.daily(since),
      this.reader.countByStatus(),
    ]);
    const found = new Map(daily.map((day) => [day.date, day]));
    return {
      days: dates.map(
        (date) =>
          found.get(date) ?? { date, placed: 0, delivered: 0, revenueAmount: 0 },
      ),
      byStatus: {
        PLACED: 0,
        CONFIRMED: 0,
        SHIPPED: 0,
        DELIVERED: 0,
        CANCELLED: 0,
        ...counts,
      },
    };
  }
}
