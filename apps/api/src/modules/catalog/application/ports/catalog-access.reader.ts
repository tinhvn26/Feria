import type { ShopState } from '../../../shops/contracts/shops.api.js';
import type { CatalogActor } from './catalog-actor.js';

export interface CatalogAccessReader {
  isActiveAccount(actor: CatalogActor): Promise<boolean>;
  findShopState(shopId: string): Promise<ShopState | null>;
}
