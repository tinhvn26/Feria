import type { Page } from './common.js';

export const SORTS = ['newest', 'price-asc', 'price-desc', 'name-asc'] as const;
export type Sort = (typeof SORTS)[number];

export const PRODUCT_STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export const REVIEW_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

/** Attribute definitions of one category. */
export const MAX_DEFINITIONS = 10;
/** Pictures of one product, and of one variant. */
export const MAX_IMAGES = 10;
export const IMAGE_TYPES: readonly string[] = [
  'image/png',
  'image/jpeg',
  'image/webp',
];
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;

export interface ProductImage {
  url: string;
  alt: string;
  assetId?: string;
  thumbnailUrl?: string;
}

/** GET /catalog/products and /catalog/browse. */
export interface ProductSummary {
  id: string;
  categoryId: string;
  shopId: string | null;
  brandId: string | null;
  name: string;
  slug: string;
  coverImage: ProductImage | null;
  priceFromAmount: number | null;
  currency: 'VND';
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
}

export interface BrowsePage {
  items: ProductSummary[];
  hasNext: boolean;
  nextCursor: string | null;
}

export interface Variant {
  id: string;
  sku: string;
  name: string;
  priceAmount: number;
  currency: 'VND';
  isActive: boolean;
  attributes: Record<string, string>;
  images: ProductImage[];
}

/** GET /catalog/products/:slug: only the variants on sale. */
export interface PublicProduct {
  id: string;
  categoryId: string;
  shopId: string | null;
  brandId: string | null;
  name: string;
  slug: string;
  description: string;
  images: ProductImage[];
  variants: Variant[];
  priceFromAmount: number | null;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
}

export interface AttributeDefinition {
  key: string;
  values: string[];
  required: boolean;
}

/** GET /catalog/categories/tree. */
export interface CategoryNode {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  attributeDefinitions: AttributeDefinition[];
  children: CategoryNode[];
}

export interface Brand {
  id: string;
  name: string;
  slug: string;
}

/** POST /catalog/quote. */
export interface Quote {
  lines: { variantId: string; unitPriceAmount: number }[];
}

/** A product as its seller and administrators see it. */
export interface SellerProduct {
  id: string;
  shopId: string | null;
  categoryId: string;
  brandId: string | null;
  name: string;
  slug: string;
  description: string;
  images: ProductImage[];
  status: ProductStatus;
  version: number;
  variants: Variant[];
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
}

export interface ReviewOutcome {
  status: 'APPROVED' | 'REJECTED';
  note: string | null;
  reviewedAt: string;
}

export interface ProductReviewState {
  open: 'DRAFT' | 'PENDING' | null;
  lastReview: ReviewOutcome | null;
}

/** GET /seller/shops/:shopId/catalog/products. */
export type SellerProductPage = Page<
  SellerProduct & { review: ProductReviewState }
>;

/** GET /seller/shops/:shopId/catalog/products/:id. */
export interface SellerProductState {
  product: SellerProduct;
  /** The proposal being edited or waiting for review; edits apply to its snapshot. */
  revision: {
    id: string;
    version: number;
    status: 'DRAFT' | 'PENDING';
    snapshot: SellerProduct;
  } | null;
  lastReview: ReviewOutcome | null;
}

/** One item of GET /admin/catalog/reviews. */
export interface CatalogReview {
  id: string;
  productId: string;
  version: number;
  status: ReviewStatus;
  /** The product as it will be published when approved. */
  snapshot: SellerProduct;
  submittedBy: string | null;
  /** null when the system voided the proposal because the product was saved directly. */
  reviewedBy: string | null;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

export type CatalogReviewPage = Page<CatalogReview>;

/** GET /admin/catalog/products: products of every shop, in every status. */
export type AdminProductPage = Page<SellerProduct>;

/** GET /admin/catalog/products/:id/audit. */
export interface CatalogAuditEntry {
  id: string;
  /** null once the account is gone. */
  actorId: string | null;
  action: string;
  createdAt: string;
}

export interface AdminCategory {
  id: string;
  name: string;
  slug: string;
  version: number;
  parentId: string | null;
  attributeDefinitions: AttributeDefinition[];
  createdAt: string;
}

export interface AdminBrand {
  id: string;
  name: string;
  slug: string;
  version: number;
  createdAt: string;
}
