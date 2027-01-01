import type { Page } from './common.js';

export const WAREHOUSE_CODE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/;
export const MAX_STOCK_QUANTITY = 1_000_000_000;

export interface Warehouse {
  id: string;
  shopId: string | null;
  name: string;
  code: string;
  priority: number;
  isActive: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface Stock {
  id: string;
  warehouseId: string;
  variantId: string;
  onHand: number;
  reserved: number;
  available: number;
  version: number;
  updatedAt: string;
}

export type StockPage = Page<Stock>;

export type MovementType =
  | 'RECEIPT'
  | 'ADJUSTMENT'
  | 'TRANSFER_OUT'
  | 'TRANSFER_IN'
  | 'RESERVE'
  | 'RELEASE'
  | 'EXPIRE'
  | 'SHIP'
  | 'RETURN';

export interface StockMovement {
  id: string;
  warehouseId: string;
  type: MovementType;
  onHandDelta: number;
  reservedDelta: number;
  reason: string;
  createdAt: string;
}

export type MovementPage = Page<StockMovement>;

/** GET /admin/inventory/overview. */
export interface OverviewRow {
  variantId: string;
  sku: string;
  variantName: string;
  productId: string;
  productName: string;
  productSlug: string;
  shopId: string;
  shopName: string;
  shopStatus: string;
  onHand: number;
  reserved: number;
  available: number;
}

export type OverviewPage = Page<OverviewRow>;

/** GET /inventory/availability. */
export interface Availability {
  variantId: string;
  inStock: boolean;
}
