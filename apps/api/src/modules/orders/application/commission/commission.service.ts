import type { ShopAccess } from '../../../shops/contracts/shops.api.js';
import {
  OrderNotFoundError,
  OrderStateError,
  OrderValidationError,
} from '../../domain/errors/order.errors.js';
import {
  commissionMonth,
  monthInput,
} from '../../domain/policies/commission.policy.js';
import { orderPaging } from '../../domain/policies/order-input.policy.js';
import type {
  CommissionFilter,
  CommissionStore,
  MonthlyCommission,
} from '../ports/commission.store.js';
import type { OrderActor } from '../ports/order-unit-of-work.js';
import {
  authorizeScope,
  type FulfilmentScope,
} from '../shared/fulfilment-scope.js';

type CommissionStatus = 'DUE' | 'OPEN' | 'COLLECTED';

export class CommissionService {
  constructor(
    private readonly store: CommissionStore,
    private readonly shops: ShopAccess,
    private readonly clock: { now(): Date },
  ) {}

  async list(
    scope: FulfilmentScope,
    query: { status?: unknown; page?: unknown; limit?: unknown },
    actor: OrderActor,
  ) {
    await authorizeScope(this.shops, scope, actor);
    const { page, limit } = orderPaging(query.page, query.limit);
    const shop = scope.kind === 'shop' ? { shopId: scope.shopId } : {};
    const current = commissionMonth(this.clock.now());
    const [{ items, total }, dueAmount] = await Promise.all([
      this.store.list(
        { ...shop, ...byStatus(query.status, current) },
        page,
        limit,
      ),
      this.store.amount({ ...shop, ...byStatus('DUE', current) }),
    ]);
    return {
      items: items.map((bill) => toBill(bill, current)),
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
      dueAmount,
    };
  }

  /** Records that the shop paid an ended month. Repeating it changes nothing. */
  async collect(shopId: string, monthText: unknown, actor: OrderActor) {
    await authorizeScope(this.shops, { kind: 'admin' }, actor);
    const month = monthInput(monthText);
    const now = this.clock.now();
    const current = commissionMonth(now);
    const due = await this.find(shopId, month);
    if (month >= current)
      throw new OrderStateError(
        'Tháng này chưa kết thúc nên chưa chốt được hoa hồng',
      );
    if (due.collectedAt) return toBill(due, current);
    await this.store.collect({
      shopId,
      month,
      amount: due.commissionAmount,
      collectedBy: actor.userId,
      collectedAt: now,
    });
    return toBill(await this.find(shopId, month), current);
  }

  private async find(shopId: string, month: string) {
    const { items } = await this.store.list({ shopId, month }, 1, 1);
    if (!items[0])
      throw new OrderNotFoundError('Shop không có hoa hồng trong tháng này');
    return items[0];
  }
}

function byStatus(status: unknown, current: string): CommissionFilter {
  switch (status) {
    case undefined:
      return {};
    case 'DUE':
      return { before: current, collected: false };
    case 'OPEN':
      return { from: current };
    case 'COLLECTED':
      return { collected: true };
    default:
      throw new OrderValidationError('status không hợp lệ');
  }
}

function toBill(
  bill: MonthlyCommission,
  current: string,
): MonthlyCommission & { status: CommissionStatus } {
  const status = bill.collectedAt
    ? 'COLLECTED'
    : bill.month < current
      ? 'DUE'
      : 'OPEN';
  return { ...bill, status };
}
