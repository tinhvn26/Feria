import type { Page } from './common.js';

export const ORDER_STATUSES = [
  'PLACED',
  'CONFIRMED',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
  'RETURNED',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Each order (one per shop) pays this, unless its goods reach FREE_SHIPPING_FROM_AMOUNT. */
export const SHIPPING_FEE_AMOUNT = 30_000;
export const FREE_SHIPPING_FROM_AMOUNT = 500_000;

export interface OrderLine {
  variantId: string;
  productId: string;
  productName: string;
  variantName: string;
  sku: string;
  /** Picture taken when the order was placed; null when the product had none. */
  imageUrl: string | null;
  quantity: number;
  unitPriceAmount: number;
  lineTotalAmount: number;
}

export interface Order {
  id: string;
  checkoutId: string;
  buyerId: string;
  shopId: string | null;
  status: OrderStatus;
  lines: OrderLine[];
  /** The goods alone. */
  subtotalAmount: number;
  shippingFeeAmount: number;
  /** Goods plus shipping: what the buyer pays on delivery. */
  totalAmount: number;
  currency: 'VND';
  shippingAddress: {
    recipientName: string;
    phoneNumber: string;
    addressLine: string;
  };
  note: string | null;
  cancelReason: string | null;
  cancelledBy: string | null;
  /** Why the parcel came back undelivered. */
  returnReason: string | null;
  version: number;
  createdAt: string;
  confirmedAt: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  returnedAt: string | null;
}

export type OrderPage = Page<Order>;

export const MAX_SUMMARY_DAYS = 90;

/** GET /admin/orders/summary and /seller/shops/:shopId/orders/summary. */
export interface OrderSummary {
  /** One entry per calendar day in Vietnam, oldest first, today last. */
  days: {
    date: string;
    placed: number;
    delivered: number;
    /** Goods money of the orders delivered that day, without shipping. */
    revenueAmount: number;
  }[];
  /** Every order ever placed, by its status now. */
  byStatus: Record<OrderStatus, number>;
}

/** POST /orders: one order per shop. */
export interface PlacedOrders {
  checkoutId: string;
  orders: Order[];
}

/** GET /orders/:id/reviews: what the buyer wrote. */
export interface OrderReview {
  variantId: string;
  rating: number;
  comment: string | null;
  createdAt: string;
}

export interface ProductReview {
  id: string;
  rating: number;
  comment: string | null;
  variantName: string;
  reviewer: string;
  createdAt: string;
}

/** GET /reviews. */
export interface ProductReviewPage {
  average: number | null;
  total: number;
  items: ProductReview[];
}
