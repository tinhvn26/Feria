import "server-only";
import type {
  AdminBrand,
  AdminCategory,
  AdminProductPage,
  CatalogAuditEntry,
  CatalogReviewPage,
  CommissionPage,
  CommissionStatus,
  MovementPage,
  Order,
  OrderPage,
  OrderStatus,
  OrderSummary,
  OverviewPage,
  ProductStatus,
  ReviewStatus,
  SellerProduct,
  ShopPage,
  User,
  UserPage,
  UserRole,
} from "@feria/contracts";
import { getShop } from "@/features/catalog/api";
import { api, type ApiResult } from "@/shared/api/client";

/** Suspended shops are hidden from the public read, so they get a plain label. */
export async function shopNames(ids: (string | null)[]) {
  const shops = await Promise.all([...new Set(ids.filter((id): id is string => id !== null))].map((id) => getShop(id)));
  const names = new Map(shops.filter((shop) => shop !== null).map((shop) => [shop.id, shop.name]));
  return (id: string | null) => (id === null ? "Feria" : (names.get(id) ?? "Shop đang bị khoá"));
}

export function listReviews(status: ReviewStatus, page: number, limit: number): Promise<ApiResult<CatalogReviewPage>> {
  return api<CatalogReviewPage>(`/admin/catalog/reviews?status=${status}&page=${page}&limit=${limit}`);
}

export function listProducts(query: { q: string; status?: ProductStatus; shopId?: string; page: number; limit: number }): Promise<ApiResult<AdminProductPage>> {
  const params = new URLSearchParams({ page: String(query.page), limit: String(query.limit) });
  if (query.q) params.set("q", query.q);
  if (query.status) params.set("status", query.status);
  if (query.shopId) params.set("shopId", query.shopId);
  return api<AdminProductPage>(`/admin/catalog/products?${params}`);
}

/** The latest changes of a product, each with the name of who made it. */
export async function productHistory(id: string): Promise<ApiResult<(CatalogAuditEntry & { actor: string })[]>> {
  const result = await api<CatalogAuditEntry[]>(`/admin/catalog/products/${id}/audit?limit=20`);
  if (!result.ok) return result;
  const ids = [...new Set(result.data.flatMap((entry) => entry.actorId ?? []))];
  const users = await Promise.all(ids.map((actorId) => api<User>(`/admin/users/${actorId}`)));
  const names = new Map(users.flatMap((user) => (user.ok ? [[user.data.id, user.data.fullName] as const] : [])));
  return { ...result, data: result.data.map((entry) => ({ ...entry, actor: names.get(entry.actorId ?? "") ?? "Tài khoản không còn" })) };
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

export function orderSummary(days: number): Promise<ApiResult<OrderSummary>> {
  return api<OrderSummary>(`/admin/orders/summary?days=${days}`);
}

export function listAdminOrders(query: { status?: OrderStatus; shopId?: string; code?: string; page: number; limit: number }): Promise<ApiResult<OrderPage>> {
  const params = new URLSearchParams({ page: String(query.page), limit: String(query.limit) });
  if (query.status) params.set("status", query.status);
  if (query.shopId) params.set("shopId", query.shopId);
  if (query.code) params.set("code", query.code);
  return api<OrderPage>(`/admin/orders?${params}`);
}

export function listCommission(query: { status: CommissionStatus; page: number; limit: number }): Promise<ApiResult<CommissionPage>> {
  return api<CommissionPage>(`/admin/commission?status=${query.status}&page=${query.page}&limit=${query.limit}`);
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
