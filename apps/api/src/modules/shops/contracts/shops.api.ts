import type { ShopActor } from '../domain/policies/shop-access.policy.js';

export const SHOP_ACCESS = Symbol('SHOP_ACCESS');

export interface ShopAccess {
  requireManageable(shopId: string, actor: ShopActor): Promise<void>;
  assertSellable(shopIds: readonly string[]): Promise<void>;
}

export {
  assertShopManageable,
  mayManageShop,
} from '../domain/policies/shop-access.policy.js';
export type {
  ShopActor,
  ShopState,
} from '../domain/policies/shop-access.policy.js';
export {
  ShopAccessDeniedError,
  ShopNotFoundError,
  ShopUnavailableError,
} from '../domain/errors/shop.errors.js';
