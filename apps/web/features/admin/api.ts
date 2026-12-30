import "server-only";
import type {
  AdminBrand,
  AdminCategory,
  CatalogReview,
  MovementPage,
  Order,
  OrderPage,
  OrderStatus,
  OverviewPage,
  ReviewStatus,
  SellerProduct,
  ShopPage,
  UserPage,
  UserRole,
} from "@feria/contracts";
import { api, type ApiResult } from "@/shared/api/client";

export function listReviews(status: ReviewStatus, limit: number): Promise<ApiResult<CatalogReview[]>> {
  return api<CatalogReview[]>(`/admin/catalog/reviews?status=${status}&limit=${limit}`);
}

/** The live product a proposal would replace; null when it cannot be read (the review still shows the proposal). */
export async function getAdminProduct(id: string): Promise<SellerProduct | null> {
  const result = await api<SellerProduct>(`/admin/catalog/products/${id}`);
  return result.ok ? result.data : null;
}

export function listAdminCategories(): Promise<ApiResult<AdminCategory[]>> {
  return api<AdminCategory[]>("/admin/catalog/categories");
}

export function listAdminBrands(): Promise<ApiResult<AdminBrand[]>> {
  return api<AdminBrand[]>("/admin/catalog/brands");
}

export function listUsers(query: { q: string; role?: UserRole; status?: string; page: number; limit: number }): Promise<ApiResult<UserPage>> {
  const params = new URLSearchParams({ page: String(query.page), limit: String(query.limit) });
  if (query.q) params.set("q", query.q);
  if (query.role) params.set("role", query.role);
  if (query.status) params.set("status", query.status);
  return api<UserPage>(`/admin/users?${params}`);
}

export function listShops(query: { q: string; status?: string; page: number; limit: number }): Promise<ApiResult<ShopPage>> {
  const params = new URLSearchParams({ page: String(query.page), limit: String(query.limit) });
  if (query.q) params.set("q", query.q);
  if (query.status) params.set("status", query.status);
  return api<ShopPage>(`/admin/shops?${params}`);
}

export function listAdminOrders(query: { status?: OrderStatus; shopId?: string; page: number; limit: number }): Promise<ApiResult<OrderPage>> {
  const params = new URLSearchParams({ page: String(query.page), limit: String(query.limit) });
  if (query.status) params.set("status", query.status);
  if (query.shopId) params.set("shopId", query.shopId);
  return api<OrderPage>(`/admin/orders?${params}`);
}

export function stockOverview(query: { max?: number; shop?: string; page: number; limit: number }): Promise<ApiResult<OverviewPage>> {
  const params = new URLSearchParams({ page: String(query.page), limit: String(query.limit) });
  if (query.max !== undefined) params.set("maxAvailable", String(query.max));
  if (query.shop) params.set("shopId", query.shop);
  return api<OverviewPage>(`/admin/inventory/overview?${params}`);
}

/** Uses the shop's own route, which admins may read; it refuses suspended shops (409). */
export function variantMovements(shopId: string, variantId: string, page: number, limit: number): Promise<ApiResult<MovementPage>> {
  const params = new URLSearchParams({ variantId, page: String(page), limit: String(limit) });
  return api<MovementPage>(`/seller/shops/${shopId}/inventory/movements?${params}`);
}

/** null when the order does not exist (or the id is not one). */
export async function getAdminOrder(id: string): Promise<Order | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const result = await api<Order>(`/admin/orders/${id}`);
  if (!result.ok && (result.status === 404 || result.status === 400)) return null;
  if (!result.ok) throw new Error(`GET admin order failed with status ${result.status}`);
  return result.data;
}
