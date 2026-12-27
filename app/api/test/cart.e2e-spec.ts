import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { CartModule } from '../src/modules/cart/cart.module.js';
import {
  createIdentityTestApp,
  type IdentityTestApp,
} from './support/identity-app.js';

interface CartBody {
  lines: { variantId: string; quantity: number; available: boolean }[];
}

describe('Cart', () => {
  let context: IdentityTestApp;
  let mediaDirectory: string;
  let buyer: string;
  let other: string;
  const shirt = randomUUID();
  const mug = randomUUID();
  const draft = randomUUID();

  const send = (
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    token?: string,
    body?: object,
  ) => {
    const request = context.http()[method](path);
    if (token) request.set('Authorization', `Bearer ${token}`);
    return body ? request.send(body) : request;
  };
  const add = (token: string, variantId: string, quantity = 1) =>
    send('post', '/cart/items', token, { variantId, quantity });
  const quantities = (body: unknown) =>
    (body as CartBody).lines.map((l) => [l.variantId, l.quantity]);
  const cartOf = async (token: string) =>
    quantities((await send('get', '/cart', token).expect(200)).body);

  beforeAll(async () => {
    mediaDirectory = await mkdtemp(join(tmpdir(), 'marketplace-cart-e2e-'));
    vi.stubEnv('MEDIA_STORAGE_PATH', mediaDirectory);
    context = await createIdentityTestApp([CartModule]);
    // Accounts are made once: hashing passwords for every test takes most of a minute.
    const owner = await context.register('cart-owner@example.com');
    for (const name of ['buyer', 'other'])
      await context.register(`cart-${name}@example.com`);
    buyer = (await context.login('cart-buyer@example.com')).accessToken;
    other = (await context.login('cart-other@example.com')).accessToken;
    const { prisma } = context;
    await prisma.shop.create({
      data: { id: 'shop', ownerId: owner.id, name: 'Shop An', slug: 'shop-an' },
    });
    await prisma.catalogCategory.create({
      data: { id: 'cat', name: 'Cat', slug: 'cat' },
    });
    for (const [slug, shopId, variantId, status] of [
      ['shirt', 'shop', shirt, 'PUBLISHED'],
      ['mug', null, mug, 'PUBLISHED'],
      ['draft', null, draft, 'DRAFT'],
    ] as const)
      await prisma.catalogProduct.create({
        data: {
          id: slug,
          categoryId: 'cat',
          shopId,
          name: `Product ${slug}`,
          slug,
          searchText: slug,
          status,
          variants: {
            create: {
              id: variantId,
              sku: slug,
              name: 'Red',
              priceAmount: 150000,
            },
          },
        },
      });
  });
  beforeEach(() => context.prisma.cartItem.deleteMany());
  afterAll(async () => {
    await context?.close();
    if (mediaDirectory)
      await rm(mediaDirectory, { recursive: true, force: true });
  });

  it('needs a signed-in user on every route', async () => {
    const item = { variantId: shirt, quantity: 1 };
    for (const [method, path, body] of [
      ['get', '/cart', undefined],
      ['post', '/cart/items', item],
      ['patch', `/cart/items/${shirt}`, { quantity: 1 }],
      ['delete', `/cart/items/${shirt}`, undefined],
      ['post', '/cart/merge', { lines: [item] }],
    ] as const)
      await send(method, path, undefined, body).expect(401);
  });

  it('adds, shows, changes and removes lines', async () => {
    expect(await cartOf(buyer)).toEqual([]);
    await add(buyer, mug).expect(200);
    const added = await add(buyer, shirt, 2).expect(200);
    expect(added.headers['cache-control']).toBe('no-store');
    expect(added.body.lines[1]).toEqual({
      variantId: shirt,
      quantity: 2,
      unitPriceAmount: 150000,
      addedUnitPriceAmount: 150000,
      available: true,
      productSlug: 'shirt',
      productName: 'Product shirt',
      variantName: 'Red',
      imageUrl: null,
      shopId: 'shop',
      shopName: 'Shop An',
    });
    expect(quantities((await add(buyer, shirt, 3).expect(200)).body)).toEqual([
      [mug, 1],
      [shirt, 5],
    ]);

    const path = `/cart/items/${shirt}`;
    const changed = await send('patch', path, buyer, { quantity: 1 });
    expect([changed.status, quantities(changed.body)]).toEqual([
      200,
      [
        [mug, 1],
        [shirt, 1],
      ],
    ]);
    for (let i = 0; i < 2; i++) {
      const removed = await send('delete', path, buyer).expect(200);
      expect(quantities(removed.body)).toEqual([[mug, 1]]);
    }
    const gone = await send('patch', path, buyer, { quantity: 1 }).expect(404);
    expect(gone.body).toMatchObject({
      statusCode: 404,
      error: 'Not Found',
      code: 'CART_ITEM_NOT_FOUND',
    });
    expect(await cartOf(other)).toEqual([]);
  });

  it('refuses variants that are not sold and marks those that stop being sold', async () => {
    for (const variantId of [draft, randomUUID()]) {
      const refused = await add(buyer, variantId).expect(409);
      expect(refused.body.code).toBe('CART_ITEM_UNAVAILABLE');
    }
    await add(buyer, shirt).expect(200);
    await context.prisma.shop.update({
      where: { id: 'shop' },
      data: { status: 'SUSPENDED' },
    });
    await context.prisma.catalogVariant.update({
      where: { id: shirt },
      data: { priceAmount: 99000 },
    });
    const { body } = await send('get', '/cart', buyer).expect(200);
    expect(body.lines).toMatchObject([
      {
        available: false,
        unitPriceAmount: 99000,
        addedUnitPriceAmount: 150000,
      },
    ]);
    await context.prisma.shop.update({
      where: { id: 'shop' },
      data: { status: 'ACTIVE' },
    });
  });

  it('merges a guest cart once, however often it is sent', async () => {
    await add(buyer, shirt, 5).expect(200);
    const lines = [shirt, draft, mug].map((variantId) => ({
      variantId,
      quantity: 2,
    }));
    for (let i = 0; i < 2; i++) {
      const merged = await send('post', '/cart/merge', buyer, { lines });
      expect([merged.status, quantities(merged.body)]).toEqual([
        200,
        [
          [shirt, 2],
          [mug, 2],
        ],
      ]);
    }
  });

  it('refuses a 101st product', async () => {
    const { id: userId } = await context.prisma.user.findUniqueOrThrow({
      where: { emailNormalized: 'cart-buyer@example.com' },
    });
    const ids = Array.from({ length: 100 }, () => randomUUID());
    await context.prisma.catalogVariant.createMany({
      data: ids.map((id) => ({
        id,
        productId: 'mug',
        sku: id,
        name: id,
        priceAmount: 1,
      })),
    });
    await context.prisma.cartItem.createMany({
      data: ids.map((variantId) => ({
        userId,
        variantId,
        quantity: 1,
        addedUnitPriceAmount: 1,
      })),
    });
    const refused = await add(buyer, shirt).expect(409);
    expect(refused.body.code).toBe('CART_FULL');
    await add(buyer, ids[0]).expect(200);
  });

  it.each([
    ['post', '/cart/items', { variantId: 'x', quantity: 1 }],
    ['post', '/cart/items', { variantId: randomUUID(), quantity: 0 }],
    ['post', '/cart/items', { variantId: randomUUID(), quantity: 1000 }],
    ['post', '/cart/items', { variantId: randomUUID(), quantity: '2' }],
    ['post', '/cart/items', { variantId: randomUUID(), quantity: 1, price: 1 }],
    ['patch', `/cart/items/${randomUUID()}`, { quantity: 1.5 }],
    ['patch', '/cart/items/x', { quantity: 1 }],
    ['delete', '/cart/items/x', undefined],
    ['post', '/cart/merge', { lines: [] }],
    ['post', '/cart/merge', { lines: [{ variantId: 'x', quantity: 1 }] }],
    ['post', '/cart/merge', { lines: 'all' }],
  ] as const)('answers 400 to %s %s %o', async (method, path, body) => {
    await send(method, path, buyer, body).expect(400);
  });
});
