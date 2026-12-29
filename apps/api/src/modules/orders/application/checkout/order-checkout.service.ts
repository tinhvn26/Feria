import { createHash } from 'node:crypto';
import type {
  CatalogPricing,
  CatalogQuoteLine,
} from '../../../catalog/contracts/catalog-pricing.api.js';
import {
  InventoryNotFoundError,
  type InventoryReservations,
  ReservationStateError,
} from '../../../inventory/contracts/inventory.api.js';
import {
  placeOrder,
  type Order,
  type ShippingAddress,
} from '../../domain/entities/order.js';
import {
  OrderAccessDeniedError,
  OrderIdempotencyConflictError,
  OrderOutOfStockError,
} from '../../domain/errors/order.errors.js';
import {
  checkoutLines,
  idempotencyKey,
  orderNote,
  shippingAddress,
  type CheckoutLineInput,
} from '../../domain/policies/order-input.policy.js';
import type {
  OrderActor,
  OrderCheckoutRecord,
  OrderUnitOfWork,
} from '../ports/order-unit-of-work.js';
import { translateExternal } from '../shared/external-errors.js';
import { toOrderView, type OrderView } from '../shared/order-view.js';

export interface PlaceOrderInput {
  idempotencyKey: string;
  lines: CheckoutLineInput[];
  shippingAddress: ShippingAddress;
  note?: string | null;
}

export interface PlaceOrderResult {
  created: boolean;
  checkoutId: string;
  orders: OrderView[];
}

type Checkout = { checkout: OrderCheckoutRecord; orders: Order[] };

export class OrderCheckoutService {
  constructor(
    private readonly unitOfWork: OrderUnitOfWork,
    private readonly pricing: CatalogPricing,
    private readonly reservations: InventoryReservations,
    private readonly ids: { next(): string },
    private readonly clock: { now(): Date },
  ) {}

  async place(input: PlaceOrderInput, actor: OrderActor): Promise<PlaceOrderResult> {
    const key = idempotencyKey(input.idempotencyKey);
    const lines = checkoutLines(input.lines);
    const address = shippingAddress(input.shippingAddress);
    const note = orderNote(input.note);
    const requestHash = createHash('sha256')
      .update(JSON.stringify({ lines, shippingAddress: address, note }))
      .digest('hex');

    const existing = await this.unitOfWork.read((tx) =>
      tx.orders.findCheckout(actor.userId, key),
    );
    if (existing) return replay(existing, requestHash);

    const first = await this.pricing.quote({ lines }).catch(translateExternal);
    const groups = new Map<string | null, CatalogQuoteLine[]>();
    for (const line of first.lines)
      groups.set(line.shopId, [...(groups.get(line.shopId) ?? []), line]);

    const now = this.clock.now();
    const checkout: OrderCheckoutRecord = {
      id: this.ids.next(),
      buyerId: actor.userId,
      idempotencyKey: key,
      requestHash,
      createdAt: now,
    };
    const held: string[] = [];
    const orders: Order[] = [];
    let saved: Checkout;
    try {
      for (const [shopId, quoted] of groups) {
        const id = this.ids.next();
        const reservation = await this.reservations.reserve({
          idempotencyKey: `order:${id}`,
          reference: id,
          lines: quoted.map(({ variantId, quantity }) => ({
            variantId,
            quantity,
          })),
        });
        held.push(reservation.reservationId);
        orders.push(
          placeOrder({
            id,
            checkoutId: checkout.id,
            buyerId: actor.userId,
            shopId,
            reservationId: reservation.reservationId,
            lines: quoted.map((line) => ({
              variantId: line.variantId,
              productId: line.productId,
              productName: line.productName,
              variantName: line.variantName,
              sku: line.sku,
              imageUrl: line.imageUrl,
              quantity: line.quantity,
              unitPriceAmount: line.unitPriceAmount,
              lineTotalAmount: line.lineTotalAmount,
              productVersion: line.productVersion,
            })),
            shippingAddress: address,
            note,
            now,
          }),
        );
      }
      await this.pricing.quote({
        lines: first.lines.map((line) => ({
          variantId: line.variantId,
          quantity: line.quantity,
          expectedUnitPriceAmount: line.unitPriceAmount,
          expectedProductVersion: line.productVersion,
        })),
      });
      saved = await this.unitOfWork.run(async (tx) => {
        if (!(await tx.access.isActiveAccount(actor)))
          throw new OrderAccessDeniedError();
        const raced = await tx.orders.findCheckout(actor.userId, key);
        if (raced) return raced;
        await tx.orders.insertCheckout(checkout, orders);
        for (const order of orders)
          await tx.reservations.confirm(order.reservationId).catch(outOfStock);
        await tx.cart.remove(
          actor.userId,
          lines.map((line) => line.variantId),
        );
        return { checkout, orders };
      });
    } catch (error) {
      const found = await this.unitOfWork
        .run(async (tx) => {
          const checkout = await tx.orders.findCheckout(actor.userId, key);
          if (!checkout)
            for (const id of held)
              await tx.reservations.release(id).catch(ignoreGone);
          return checkout;
        })
        .catch(() => undefined);
      if (!found) translateExternal(error);
      saved = found;
    }

    if (saved.checkout.id !== checkout.id) {
      await this.releaseAll(held);
      return replay(saved, requestHash);
    }
    return {
      created: true,
      checkoutId: checkout.id,
      orders: saved.orders.map(toOrderView),
    };
  }

  private async releaseAll(reservationIds: string[]) {
    for (const id of reservationIds)
      await this.reservations.release(id).catch(() => undefined);
  }
}

function ignoreGone(error: unknown): void {
  if (
    !(error instanceof ReservationStateError) &&
    !(error instanceof InventoryNotFoundError)
  )
    throw error;
}

function outOfStock(error: unknown): never {
  ignoreGone(error);
  throw new OrderOutOfStockError();
}

function replay(existing: Checkout, requestHash: string): PlaceOrderResult {
  if (existing.checkout.requestHash !== requestHash)
    throw new OrderIdempotencyConflictError();
  return {
    created: false,
    checkoutId: existing.checkout.id,
    orders: existing.orders.map(toOrderView),
  };
}
