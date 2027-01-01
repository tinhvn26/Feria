import type {
  Order,
  OrderLine,
  OrderSnapshot,
} from '../../domain/entities/order.js';

export type OrderView = Omit<
  OrderSnapshot,
  'reservationId' | 'updatedAt' | 'lines' | 'commissionAmount'
> & {
  lines: Omit<OrderLine, 'productVersion'>[];
  /** What the buyer pays on delivery: goods plus shipping. */
  totalAmount: number;
};

export interface OrderPage {
  items: OrderView[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export function toOrderView(order: Order): OrderView {
  const {
    reservationId: _reservationId,
    updatedAt: _updatedAt,
    commissionAmount: _commissionAmount,
    lines,
    ...rest
  } = order.toSnapshot();
  return {
    ...rest,
    totalAmount: rest.subtotalAmount + rest.shippingFeeAmount,
    lines: lines.map(({ productVersion: _productVersion, ...line }) => line),
  };
}

export function toOrderPage(
  result: { items: Order[]; total: number },
  page: number,
  limit: number,
): OrderPage {
  return {
    items: result.items.map(toOrderView),
    total: result.total,
    page,
    limit,
    pages: Math.ceil(result.total / limit),
  };
}
