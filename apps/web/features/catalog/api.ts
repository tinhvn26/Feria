import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type {
  Availability,
  Brand,
  BrowsePage,
  CategoryNode,
  Page,
  ProductReviewPage,
  ProductSummary,
  PublicProduct,
  Shop,
} from "@feria/contracts";
import { callApi, type ApiResult } from "@/shared/api/client";

/** Cached reads fail loudly so the route's error boundary can offer a retry. */
function unwrap<T>(result: ApiResult<T>, what: string): T {
  if (!result.ok) throw new Error(`Không tải được ${what} (HTTP ${result.status})`);
  return result.data;
}

export async function getCategoryTree(): Promise<CategoryNode[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalog");
  return unwrap(await callApi<CategoryNode[]>("/catalog/categories/tree"), "danh mục");
}

export async function getBrands(): Promise<Brand[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalog");
  return unwrap(await callApi<Brand[]>("/catalog/brands"), "thương hiệu");
}

export async function browseProducts(cursor?: string): Promise<BrowsePage> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalog");
  const query = new URLSearchParams({ limit: "24" });
  if (cursor) query.set("cursor", cursor);
  return unwrap(await callApi<BrowsePage>(`/catalog/browse?${query}`), "sản phẩm");
}

/** `query` comes from toProductsQuery so equal searches share one cache entry. */
export async function searchProducts(query: string): Promise<Page<ProductSummary>> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalog");
  return unwrap(await callApi<Page<ProductSummary>>(`/catalog/products?${query}`), "sản phẩm");
}

export async function getProduct(slug: string): Promise<PublicProduct | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalog");
  const result = await callApi<PublicProduct>(`/catalog/products/${encodeURIComponent(slug)}`);
  if (!result.ok && (result.status === 404 || result.status === 400)) return null;
  return unwrap(result, "sản phẩm");
}

export async function getShop(id: string): Promise<Shop | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalog");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const result = await callApi<Shop>(`/shops/${id}`);
  if (!result.ok && (result.status === 404 || result.status === 400)) return null;
  return unwrap(result, "shop");
}

/** The newest reviews; null when they cannot be loaded, so the product page still renders. */
export async function getProductReviews(productId: string): Promise<ProductReviewPage | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalog", `reviews:${productId}`);
  const result = await callApi<ProductReviewPage>(`/reviews?productId=${encodeURIComponent(productId)}&limit=10`);
  return result.ok ? result.data : null;
}

/**
 * Not cached: stock changes with every order. Render it inside <Suspense>.
 * Returns {} when the API is unreachable so the page still works, just without stock labels.
 */
export async function getAvailability(variantIds: string[]): Promise<Record<string, boolean>> {
  if (variantIds.length === 0) return {};
  const result = await callApi<Availability[]>(
    `/inventory/availability?variantIds=${variantIds.slice(0, 100).join(",")}`,
  );
  return result.ok ? Object.fromEntries(result.data.map((item) => [item.variantId, item.inStock])) : {};
}

/** Flattens the tree for lookups (breadcrumbs, filter labels). */
export function flattenCategories(nodes: CategoryNode[]): CategoryNode[] {
  return nodes.flatMap((node) => [node, ...flattenCategories(node.children)]);
}
