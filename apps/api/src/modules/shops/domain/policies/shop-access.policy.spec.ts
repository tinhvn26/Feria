import { describe, expect, it } from 'vitest';
import {
  ShopAccessDeniedError,
  ShopNotFoundError,
  ShopUnavailableError,
} from '../errors/shop.errors.js';
import {
  assertShopManageable,
  isSellableShop,
  mayManageShop,
} from './shop-access.policy.js';

const owner = { userId: 'owner', role: 'CUSTOMER' as const };
const stranger = { userId: 'other', role: 'EMPLOYER' as const };
const admin = { userId: 'admin', role: 'ADMIN' as const };
const open = { ownerId: 'owner', sellable: true };
const closed = { ownerId: 'owner', sellable: false };

describe('Shop access policy', () => {
  it.each(['CUSTOMER', 'EMPLOYER'] as const)(
    'allows a %s owner to manage only their own shop',
    (role) => {
      expect(mayManageShop('owner', { userId: 'owner', role })).toBe(true);
      expect(mayManageShop('owner', { userId: 'other', role })).toBe(false);
    },
  );

  it('allows an administrator to manage any shop', () => {
    expect(mayManageShop('owner', admin)).toBe(true);
  });

  it('sells only from an active shop whose owner is active', () => {
    expect(isSellableShop({ status: 'ACTIVE' }, true)).toBe(true);
    expect(isSellableShop({ status: 'SUSPENDED' }, true)).toBe(false);
    expect(isSellableShop({ status: 'ACTIVE' }, false)).toBe(false);
  });

  it('lets the owner and an administrator work on an open shop', () => {
    expect(() => assertShopManageable(open, owner)).not.toThrow();
    expect(() => assertShopManageable(open, admin)).not.toThrow();
  });

  it.each([
    ['the shop does not exist', null, admin, ShopNotFoundError],
    ['the shop belongs to someone else', open, stranger, ShopAccessDeniedError],
    ['a stranger asks about a closed shop', closed, stranger, ShopAccessDeniedError],
    ['the shop is closed for its owner', closed, owner, ShopUnavailableError],
    ['the shop is closed for an administrator', closed, admin, ShopUnavailableError],
  ])('refuses when %s', (_reason, shop, actor, error) => {
    expect(() => assertShopManageable(shop, actor)).toThrow(error);
  });
});
