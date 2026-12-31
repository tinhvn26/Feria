import type { UserRole } from '../../../identity/contracts/identity.roles.js';
import type { ShopStatus } from '../entities/shop.js';
import {
  ShopAccessDeniedError,
  ShopNotFoundError,
  ShopUnavailableError,
} from '../errors/shop.errors.js';

export interface ShopActor {
  userId: string;
  role: UserRole;
}

export interface ShopState {
  ownerId: string;
  sellable: boolean;
}

export function mayManageShop(ownerId: string, actor: ShopActor): boolean {
  return actor.role === 'ADMIN' || ownerId === actor.userId;
}

export function isSellableShop(
  shop: { status: ShopStatus },
  ownerActive: boolean,
): boolean {
  return shop.status === 'ACTIVE' && ownerActive;
}

export function assertShopManageable(
  shop: ShopState | null,
  actor: ShopActor,
): void {
  if (!shop) throw new ShopNotFoundError();
  if (!mayManageShop(shop.ownerId, actor)) throw new ShopAccessDeniedError();
  if (!shop.sellable) throw new ShopUnavailableError();
}
