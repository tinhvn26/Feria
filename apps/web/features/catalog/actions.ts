"use server";

import type { BrowsePage } from "@feria/contracts";
import { browseProducts, getAvailability } from "./api";
import { UUID } from "@/shared/lib/uuid";

export async function loadMoreProducts(cursor: string): Promise<BrowsePage> {
  if (typeof cursor !== "string" || cursor.length === 0 || cursor.length > 500) throw new Error("Cursor không hợp lệ");
  return browseProducts(cursor);
}

/** In-stock flags for the given variants (no quantities: the API does not expose them). */
export async function checkAvailability(variantIds: string[]): Promise<Record<string, boolean>> {
  if (!Array.isArray(variantIds) || variantIds.length > 100 || !variantIds.every((id) => typeof id === "string" && UUID.test(id))) return {};
  return getAvailability(variantIds);
}
