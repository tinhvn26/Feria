import type { CategoryNode, ProductReviewState, ProductStatus, SellerProduct } from "@feria/contracts";
import { formatVnd } from "@/shared/lib/money";

export const PRODUCT_STATUS_LABEL: Record<ProductStatus, string> = { DRAFT: "Nháp", PUBLISHED: "Đang bán", ARCHIVED: "Lưu trữ" };

export function priceText(product: SellerProduct): string {
  const prices = product.variants.filter((variant) => variant.isActive).map((variant) => variant.priceAmount);
  if (prices.length === 0) return "Chưa có phân loại đang bán";
  const [min, max] = [Math.min(...prices), Math.max(...prices)];
  return min === max ? formatVnd(min) : `${formatVnd(min)} – ${formatVnd(max)}`;
}

export interface Badge {
  label: string;
  tone: "neutral" | "pending" | "live" | "rejected" | "edited";
  /** The administrator's reason when a proposal was rejected. */
  note?: string;
}

/** One label for where a product stands: its own status plus the review of its latest proposal. */
export function productBadge(status: ProductStatus, review: ProductReviewState): Badge {
  const live = status === "PUBLISHED";
  if (status === "ARCHIVED") return { label: "Lưu trữ", tone: "neutral" };
  if (review.open === "PENDING") return { label: live ? "Đang bán · bản sửa chờ duyệt" : "Chờ duyệt", tone: "pending" };
  if (review.lastReview?.status === "REJECTED")
    return { label: live ? "Đang bán · bản sửa bị từ chối" : "Bị từ chối", tone: "rejected", note: review.lastReview.note ?? undefined };
  if (review.open === "DRAFT" && live) return { label: "Đang bán · có bản sửa chưa gửi", tone: "edited" };
  return live ? { label: "Đang bán", tone: "live" } : { label: "Nháp", tone: "neutral" };
}

export type ProductOperation = "submit" | "withdraw" | "unpublish" | "archive" | "restore";

/** What the seller can do next; the API checks again, this only decides which buttons to show. */
export function productOperations(status: ProductStatus, open: ProductReviewState["open"]): ProductOperation[] {
  if (status === "ARCHIVED") return ["restore"];
  if (open === "PENDING") return ["withdraw"];
  const operations: ProductOperation[] = status === "DRAFT" || open === "DRAFT" ? ["submit"] : [];
  if (status === "PUBLISHED") operations.push("unpublish");
  return [...operations, "archive"];
}

/** "150.000", "150000" or "150 000 ₫" → 150000; null when it is not a whole amount the API accepts. */
export function parseVnd(text: string): number | null {
  const value = text.replace(/[₫đ]/gi, "").trim();
  // Separators only group thousands, so "12,5" is refused rather than read as 125.
  if (!/^(\d+|\d{1,3}([.,\s]\d{3})+)$/.test(value)) return null;
  const amount = Number(value.replace(/\D/g, ""));
  return amount <= 2147483647 ? amount : null;
}

export interface CategoryGroup {
  label: string | null;
  options: { id: string; name: string }[];
}

/**
 * Category choices: products sit in sub-categories, so roots with children become groups and childless roots stand alone.
 * `keep` adds the product's current category when it is not one of those, so saving never moves the product by accident.
 */
export function categoryGroups(tree: CategoryNode[], keep?: string): CategoryGroup[] {
  const groups = tree.map((root) =>
    root.children.length ? { label: root.name, options: root.children.map(({ id, name }) => ({ id, name })) } : { label: null, options: [{ id: root.id, name: root.name }] },
  );
  const current = keep && !groups.some((group) => group.options.some((option) => option.id === keep)) ? tree.find((root) => root.id === keep) : undefined;
  return current ? [{ label: null, options: [{ id: current.id, name: current.name }] }, ...groups] : groups;
}
