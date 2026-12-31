import type {
  ShopActor,
  ShopState,
} from '../../../shops/contracts/shops.api.js';

export interface InventoryAccessReader {
  isActiveAccount(actor: ShopActor): Promise<boolean>;
  findShopState(shopId: string): Promise<ShopState | null>;
}
