import type { TransactionReservations } from '../../../inventory/contracts/inventory.api.js';
import {
  assertShopManageable,
  type ShopAccess,
} from '../../../shops/contracts/shops.api.js';
import type { Order } from '../../domain/entities/order.js';
import { OrderAccessDeniedError } from '../../domain/errors/order.errors.js';
import {
  orderPaging,
  orderStatus,
  requiredReason,
} from '../../domain/policies/order-input.policy.js';
import type {
  OrderAccessReader,
  OrderActor,
  OrderUnitOfWork,
} from '../ports/order-unit-of-work.js';
import {
  authorizeScope,
  type FulfilmentScope,
} from '../shared/fulfilment-scope.js';
import {
  toOrderPage,
  toOrderView,
  type OrderPage,
  type OrderView,
} from '../shared/order-view.js';
import {
  findVisible,
  releaseForCancel,
  requireActiveAccount,
  transition,
} from '../shared/order-transition.js';

export class OrderFulfilmentService {
  constructor(
    private readonly unitOfWork: OrderUnitOfWork,
    private readonly shops: ShopAccess,
    private readonly clock: { now(): Date },
  ) {}

  async list(
    scope: FulfilmentScope,
    actor: OrderActor,
    query: {
      status?: unknown;
      idPrefix?: string;
      shopId?: string | null;
      buyerId?: string;
      page?: unknown;
      limit?: unknown;
    },
  ): Promise<OrderPage> {
    await authorizeScope(this.shops, scope, actor);
    const { page, limit } = orderPaging(query.page, query.limit);
    const status =
      query.status === undefined ? undefined : orderStatus(query.status);
    const filter =
      scope.kind === 'shop'
        ? { shopId: scope.shopId }
        : {
            idPrefix: query.idPrefix,
            shopId: query.shopId,
            buyerId: query.buyerId,
          };
    const result = await this.unitOfWork.read((tx) =>
      tx.orders.list({ ...filter, status, page, limit }),
    );
    return toOrderPage(result, page, limit);
  }

  async get(
    scope: FulfilmentScope,
    id: string,
    actor: OrderActor,
  ): Promise<OrderView> {
    await authorizeScope(this.shops, scope, actor);
    return toOrderView(
      await findVisible(this.unitOfWork, id, (o) => inScope(scope, o)),
    );
  }

  confirm(
    scope: FulfilmentScope,
    id: string,
    input: { version: number },
    actor: OrderActor,
  ): Promise<OrderView> {
    return this.change(scope, id, input.version, actor, {
      next: (order, now) => order.confirm(now),
      stock: (reservations, order) =>
        reservations.confirm(order.reservationId),
    });
  }

  ship(
    scope: FulfilmentScope,
    id: string,
    input: { version: number },
    actor: OrderActor,
  ): Promise<OrderView> {
    return this.change(scope, id, input.version, actor, {
      next: (order, now) => order.ship(now),
      stock: async (reservations, order) => {
        const { allocations } = await reservations.get(order.reservationId);
        const pending = new Set(
          allocations.filter((a) => !a.shipped).map((a) => a.warehouseId),
        );
        for (const warehouseId of pending)
          await reservations.ship(order.reservationId, warehouseId);
      },
    });
  }

  deliver(
    scope: FulfilmentScope,
    id: string,
    input: { version: number },
    actor: OrderActor,
  ): Promise<OrderView> {
    return this.change(scope, id, input.version, actor, {
      next: (order, now) => order.deliver(now),
      stock: async () => undefined,
    });
  }

  async takeBack(
    scope: FulfilmentScope,
    id: string,
    input: { version: number; reason: string },
    actor: OrderActor,
  ): Promise<OrderView> {
    const reason = requiredReason(input.reason);
    return this.change(scope, id, input.version, actor, {
      next: (order, now) => order.takeBack(reason, now),
      stock: (reservations, order) =>
        reservations.takeBack(order.reservationId),
    });
  }

  async cancel(
    scope: FulfilmentScope,
    id: string,
    input: { version: number; reason: string },
    actor: OrderActor,
  ): Promise<OrderView> {
    const by =
      scope.kind === 'shop' && actor.role !== 'ADMIN' ? 'SELLER' : 'ADMIN';
    return this.change(scope, id, input.version, actor, {
      next: (order, now) =>
        order.cancel(by, requiredReason(input.reason), now),
      stock: (reservations, order) =>
        releaseForCancel(reservations, order.reservationId),
    });
  }

  private async change(
    scope: FulfilmentScope,
    id: string,
    version: number,
    actor: OrderActor,
    steps: {
      next: (order: Order, now: Date) => Order;
      stock: (
        reservations: TransactionReservations,
        order: Order,
      ) => Promise<unknown>;
    },
  ): Promise<OrderView> {
    await authorizeScope(this.shops, scope, actor);
    const now = this.clock.now();
    return transition(this.unitOfWork, id, version, {
      visible: (order) => inScope(scope, order),
      next: (order) => steps.next(order, now),
      recheck: (access) => recheck(access, scope, actor),
      stock: steps.stock,
    });
  }
}

function inScope(scope: FulfilmentScope, order: Order) {
  return scope.kind === 'admin' || order.shopId === scope.shopId;
}

async function recheck(
  access: OrderAccessReader,
  scope: FulfilmentScope,
  actor: OrderActor,
): Promise<void> {
  await requireActiveAccount(access, actor);
  if (scope.kind === 'admin') {
    if (actor.role !== 'ADMIN') throw new OrderAccessDeniedError();
    return;
  }
  assertShopManageable(await access.findShopState(scope.shopId), actor);
}
