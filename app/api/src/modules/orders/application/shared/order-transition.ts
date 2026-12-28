import {
  ReservationStateError,
  type TransactionReservations,
} from '../../../inventory/contracts/inventory.api.js';
import type { Order } from '../../domain/entities/order.js';
import {
  OrderAccessDeniedError,
  OrderNotFoundError,
  OrderStateError,
  OrderVersionConflictError,
} from '../../domain/errors/order.errors.js';
import {
  orderId,
  orderVersion,
} from '../../domain/policies/order-input.policy.js';
import type {
  OrderAccessReader,
  OrderActor,
  OrderUnitOfWork,
} from '../ports/order-unit-of-work.js';
import { translateExternal } from './external-errors.js';
import { toOrderView, type OrderView } from './order-view.js';

export async function findVisible(
  unitOfWork: OrderUnitOfWork,
  id: unknown,
  visible: (order: Order) => boolean,
): Promise<Order> {
  const order = await unitOfWork.read((tx) => tx.orders.findById(orderId(id)));
  if (!order || !visible(order)) throw new OrderNotFoundError();
  return order;
}

export async function requireActiveAccount(
  access: OrderAccessReader,
  actor: OrderActor,
): Promise<void> {
  if (!(await access.isActiveAccount(actor)))
    throw new OrderAccessDeniedError(
      'Cần tài khoản đang hoạt động với quyền hiện tại',
    );
}

export async function transition(
  unitOfWork: OrderUnitOfWork,
  id: unknown,
  version: unknown,
  steps: {
    visible: (order: Order) => boolean;
    next: (order: Order) => Order;
    recheck: (access: OrderAccessReader) => Promise<void>;
    stock: (
      reservations: TransactionReservations,
      order: Order,
    ) => Promise<unknown>;
  },
): Promise<OrderView> {
  const expected = orderVersion(version);
  const known = orderId(id);
  return toOrderView(
    await unitOfWork.run(async (tx) => {
      const current = await tx.orders.findById(known);
      if (!current || !steps.visible(current)) throw new OrderNotFoundError();
      if (current.version !== expected) {
        if (alreadyApplied(current, steps.next)) return current;
        throw new OrderVersionConflictError();
      }
      const next = steps.next(current);
      if (next === current) return current;
      await steps.recheck(tx.access);
      await steps.stock(tx.reservations, current).catch(translateExternal);
      return tx.orders.save(next, expected);
    }),
  );
}

function alreadyApplied(order: Order, next: (order: Order) => Order) {
  try {
    return next(order) === order;
  } catch (error) {
    if (error instanceof OrderStateError) return false;
    throw error;
  }
}

export async function releaseForCancel(
  reservations: TransactionReservations,
  reservationId: string,
): Promise<void> {
  const shipped = new OrderStateError(
    'Hàng của đơn này đã được giao',
  );
  try {
    await reservations.release(reservationId, { refuseIfShipped: true });
  } catch (error) {
    if (!(error instanceof ReservationStateError)) throw error;
    const { status } = await reservations.get(reservationId);
    if (status !== 'EXPIRED') throw shipped;
  }
}
