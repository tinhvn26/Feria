import type { ShopAccess } from '../../../shops/contracts/shops.api.js';
import { OrderAccessDeniedError } from '../../domain/errors/order.errors.js';
import type { OrderActor } from '../ports/order-unit-of-work.js';

export type FulfilmentScope =
  { kind: 'shop'; shopId: string } | { kind: 'admin' };

export async function authorizeScope(
  shops: ShopAccess,
  scope: FulfilmentScope,
  actor: OrderActor,
): Promise<void> {
  if (scope.kind === 'shop')
    await shops.requireManageable(scope.shopId, actor);
  else if (actor.role !== 'ADMIN') throw new OrderAccessDeniedError();
}
