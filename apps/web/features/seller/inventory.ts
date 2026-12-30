import type { SellerProduct } from "@feria/contracts";

export interface VariantEntry {
  productName: string;
  variantName: string;
  sku: string;
}

/** Variant choices grouped by product, and a lookup to name the variant of each stock row. */
export function variantDirectory(products: SellerProduct[]) {
  const byId = new Map<string, VariantEntry>();
  const groups = products
    .filter((product) => product.variants.length > 0)
    .map((product) => ({
      label: product.name,
      options: product.variants.map((variant) => {
        byId.set(variant.id, { productName: product.name, variantName: variant.name, sku: variant.sku });
        return { id: variant.id, name: `${variant.name} · ${variant.sku}` };
      }),
    }));
  return { groups, byId };
}
