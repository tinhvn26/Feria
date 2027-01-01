export const SHIPPING_FEE_AMOUNT = 30_000;
export const FREE_SHIPPING_FROM_AMOUNT = 500_000;

export function shippingFee(goodsAmount: number): number {
  return goodsAmount >= FREE_SHIPPING_FROM_AMOUNT ? 0 : SHIPPING_FEE_AMOUNT;
}
