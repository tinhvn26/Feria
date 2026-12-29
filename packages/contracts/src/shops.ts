import type { Page } from './common.js';

export const SHOP_STATUSES = ['ACTIVE', 'SUSPENDED'] as const;
export type ShopStatus = (typeof SHOP_STATUSES)[number];

/** GET /shops/:id: what every visitor sees. */
export interface Shop {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
}

/** A shop as its owner sees it. */
export interface SellerShop extends Shop {
  ownerId: string;
  status: ShopStatus;
  version: number;
  updatedAt: string;
}

export interface AdminShop extends Shop {
  status: ShopStatus;
  version: number;
  owner: { fullName: string; email: string; active: boolean } | null;
}

export type ShopPage = Page<AdminShop>;
