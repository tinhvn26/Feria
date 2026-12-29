import type {
  CatalogListings,
  VariantListing,
} from '../../catalog/contracts/catalog-listings.api.js';
import {
  addItem,
  changeQuantity,
  mergeItems,
  removeItem,
  type CartItem,
  type CartLine,
} from '../domain/entities/cart.js';
import { CartItemUnavailableError } from '../domain/errors/cart.errors.js';
import type { CartRepository } from './ports/cart.repository.js';

export type CartItemInput = Pick<CartItem, 'variantId' | 'quantity'>;

export type CartLineView = VariantListing & CartItem;

export interface CartView {
  lines: CartLineView[];
}

export class CartService {
  constructor(
    private readonly carts: CartRepository,
    private readonly catalog: CatalogListings,
    private readonly clock: { now(): Date },
  ) {}

  async get(userId: string): Promise<CartView> {
    return this.view(await this.carts.list(userId));
  }

  async add(userId: string, input: CartItemInput): Promise<CartView> {
    const [item] = await this.sellable([input]);
    if (!item) throw new CartItemUnavailableError();
    const now = this.clock.now();
    return this.view(
      await this.carts.change(userId, (lines) => addItem(lines, item, now)),
    );
  }

  async setQuantity(
    userId: string,
    variantId: string,
    quantity: number,
  ): Promise<CartView> {
    return this.view(
      await this.carts.change(userId, (lines) =>
        changeQuantity(lines, variantId, quantity),
      ),
    );
  }

  async remove(userId: string, variantId: string): Promise<CartView> {
    return this.view(
      await this.carts.change(userId, (lines) => removeItem(lines, variantId)),
    );
  }

  async merge(userId: string, guest: CartItemInput[]): Promise<CartView> {
    const items = await this.sellable(guest);
    const now = this.clock.now();
    return this.view(
      await this.carts.change(userId, (lines) => mergeItems(lines, items, now)),
    );
  }

  private async sellable(inputs: CartItemInput[]): Promise<CartItem[]> {
    const listings = await this.listings(inputs);
    return inputs.flatMap(({ variantId, quantity }) => {
      const listing = listings.get(variantId);
      return listing?.available
        ? {
            variantId,
            quantity,
            addedUnitPriceAmount: listing.unitPriceAmount,
          }
        : [];
    });
  }

  private async view(lines: CartLine[]): Promise<CartView> {
    const listings = await this.listings(lines);
    return {
      lines: lines.flatMap(({ variantId, quantity, addedUnitPriceAmount }) => {
        const listing = listings.get(variantId);
        return listing ? { ...listing, quantity, addedUnitPriceAmount } : [];
      }),
    };
  }

  private async listings(
    items: { variantId: string }[],
  ): Promise<Map<string, VariantListing>> {
    const found = await this.catalog.findListings(
      items.map((item) => item.variantId),
    );
    return new Map(found.map((listing) => [listing.variantId, listing]));
  }
}
