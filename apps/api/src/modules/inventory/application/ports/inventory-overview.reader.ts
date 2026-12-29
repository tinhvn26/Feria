export const INVENTORY_OVERVIEW_READER = Symbol('INVENTORY_OVERVIEW_READER');

export interface InventoryOverviewRow {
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

export interface InventoryOverviewFilter {
  shopId?: string;
  maxAvailable?: number;
  page: number;
  limit: number;
}

export interface InventoryOverviewReader {
  overview(filter: InventoryOverviewFilter): Promise<{ items: InventoryOverviewRow[]; total: number }>;
}
