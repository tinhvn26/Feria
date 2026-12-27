import { beforeEach, describe, expect, it } from 'vitest';
import type { VariantListing } from '../../catalog/contracts/catalog-listings.api.js';
import type { CartLine } from '../domain/entities/cart.js';
import {
  CartItemNotFoundError,
  CartItemUnavailableError,
} from '../domain/errors/cart.errors.js';
import { CartService } from './cart.service.js';

const listing = (
  variantId: string,
  unitPriceAmount: number,
  available = true,
): VariantListing => ({
  variantId,
  productSlug: `slug-${variantId}`,
  productName: `Product ${variantId}`,
  variantName: 'Red',
  imageUrl: null,
  shopId: 'shop',
  shopName: 'Shop',
  unitPriceAmount,
  available,
});

describe('CartService', () => {
  let listings: Map<string, VariantListing>;
  let saved: Map<string, CartLine[]>;
  let carts: CartService;

  beforeEach(() => {
    listings = new Map(
      [listing('a', 100), listing('b', 200), listing('old', 50, false)].map(
        (l) => [l.variantId, l],
      ),
    );
    saved = new Map();
    carts = new CartService(
      {
        list: async (userId) => saved.get(userId) ?? [],
        change: async (userId, change) => {
          const lines = change(saved.get(userId) ?? []);
          saved.set(userId, lines);
          return lines;
        },
      },
      {
        findListings: async (ids) =>
          ids.flatMap((id) => listings.get(id) ?? []).reverse(),
      },
      { now: () => new Date('2026-12-24T00:00:00.000Z') },
    );
  });
  const summary = async (userId = 'an') =>
    (await carts.get(userId)).lines.map((l) => [l.variantId, l.quantity]);

  it('shows an empty cart to a user who never added anything', async () => {
    expect(await carts.get('an')).toEqual({ lines: [] });
  });

  it('adds a variant and returns the cart as the buyer sees it', async () => {
    await carts.add('an', { variantId: 'b', quantity: 1 });
    expect(await carts.add('an', { variantId: 'a', quantity: 2 })).toEqual({
      lines: [
        { ...listing('b', 200), quantity: 1, addedUnitPriceAmount: 200 },
        { ...listing('a', 100), quantity: 2, addedUnitPriceAmount: 100 },
      ],
    });
    expect(await summary('binh')).toEqual([]);
  });

  it('shows the price of today beside the price when it was added', async () => {
    await carts.add('an', { variantId: 'a', quantity: 1 });
    listings.set('a', listing('a', 130));
    expect((await carts.get('an')).lines[0]).toMatchObject({
      unitPriceAmount: 130,
      addedUnitPriceAmount: 100,
    });
  });

  it.each(['old', 'unknown'])('refuses to add %s', async (variantId) => {
    await expect(
      carts.add('an', { variantId, quantity: 1 }),
    ).rejects.toThrow(CartItemUnavailableError);
    expect(await summary()).toEqual([]);
  });

  it('keeps a line that is no longer sold, marked as such', async () => {
    await carts.add('an', { variantId: 'a', quantity: 1 });
    listings.set('a', listing('a', 100, false));
    expect((await carts.get('an')).lines).toMatchObject([
      { variantId: 'a', available: false },
    ]);
    await carts.setQuantity('an', 'a', 4);
    expect(await summary()).toEqual([['a', 4]]);
  });

  it('changes and removes a line', async () => {
    await carts.add('an', { variantId: 'a', quantity: 1 });
    expect((await carts.setQuantity('an', 'a', 9)).lines[0].quantity).toBe(9);
    await expect(carts.setQuantity('an', 'b', 1)).rejects.toThrow(
      CartItemNotFoundError,
    );
    expect(await carts.remove('an', 'a')).toEqual({ lines: [] });
    expect(await carts.remove('an', 'a')).toEqual({ lines: [] });
  });

  it('merges what a guest picked, without the variants that are not sold', async () => {
    await carts.add('an', { variantId: 'a', quantity: 5 });
    const guest = ['old', 'b', 'unknown', 'a'].map((variantId) => ({
      variantId,
      quantity: 2,
    }));
    const { lines } = await carts.merge('an', guest);
    expect(lines.map((l) => [l.variantId, l.quantity])).toEqual([
      ['a', 2],
      ['b', 2],
    ]);
  });
});
