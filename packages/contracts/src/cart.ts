export const MAX_CART_LINES = 100;
export const MAX_LINE_QUANTITY = 999;

export interface CartLine {
  variantId: string;
  quantity: number;
  /** Price last seen for this variant; re-quoted whenever the cart or checkout opens. */
  unitPriceAmount: number;
  productSlug: string;
  productName: string;
  variantName: string;
  imageUrl: string | null;
  shopId: string | null;
  shopName: string | null;
}

/** A line of a signed-in buyer's cart. */
export interface AccountLine extends CartLine {
  /** Price when the buyer added it. */
  addedUnitPriceAmount: number;
  /** False when the variant is no longer sold; the line stays in the cart but cannot be ordered. */
  available: boolean;
}

/** Every /cart route answers with all of the cart. */
export interface Cart {
  lines: AccountLine[];
}
