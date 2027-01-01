import type { ShopAccess } from '../../../shops/contracts/shops.api.js';
import { summaryDays } from '../../domain/policies/summary-days.policy.js';
import type { OrderActor } from '../ports/order-unit-of-work.js';
import type { OrderSummaryReader } from '../ports/order-summary.reader.js';
import {
  authorizeScope,
  type FulfilmentScope,
} from '../shared/fulfilment-scope.js';

export class OrderSummaryService {
  constructor(
    private readonly reader: OrderSummaryReader,
    private readonly shops: ShopAccess,
    private readonly clock: { now(): Date },
  ) {}

  async summary(scope: FulfilmentScope, days: unknown, actor: OrderActor) {
    await authorizeScope(this.shops, scope, actor);
    const shopId = scope.kind === 'shop' ? scope.shopId : undefined;
    const { since, dates } = summaryDays(days, this.clock.now());
    const [daily, counts] = await Promise.all([
      this.reader.daily(since, shopId),
      this.reader.countByStatus(shopId),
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
        RETURNED: 0,
        ...counts,
      },
    };
  }
}
