import 'reflect-metadata';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  createTestDatabase,
  type TestDatabase,
} from '../../../../../test/support/database.js';
import { PrismaService } from '../../../../platform/database/prisma.service.js';
import { removeCartLines } from '../../contracts/cart.persistence.js';
import {
  addItem,
  changeQuantity,
  mergeItems,
  removeItem,
} from '../../domain/entities/cart.js';
import { CartItemNotFoundError } from '../../domain/errors/cart.errors.js';
import { PrismaCartRepository } from './prisma-cart.repository.js';

describe('PrismaCartRepository', () => {
  let database: TestDatabase;
  let prisma: PrismaService;
  let carts: PrismaCartRepository;
  const now = new Date('2026-12-24T00:00:00.000Z');
  const later = new Date('2026-12-24T01:00:00.000Z');
  const item = (variantId: string, quantity = 1, price = 100) => ({
    variantId,
    quantity,
    addedUnitPriceAmount: price,
  });
  const add = (userId: string, variantId: string, quantity = 1, at = now) =>
    carts.change(userId, (lines) =>
      addItem(lines, item(variantId, quantity), at),
    );
  const quantities = async (userId: string) =>
    (await carts.list(userId)).map((l) => [l.variantId, l.quantity]);

  beforeAll(async () => {
    database = await createTestDatabase();
    vi.stubEnv('DATABASE_URL', database.url);
    prisma = new PrismaService();
    await prisma.$connect();
    carts = new PrismaCartRepository(prisma);
    await prisma.user.createMany({
      data: ['an', 'binh'].map((id) => ({
        id,
        fullName: id,
        emailNormalized: `${id}@example.com`,
        passwordHash: 'hash',
      })),
    });
    await prisma.catalogCategory.create({
      data: { id: 'cat', name: 'Cat', slug: 'cat' },
    });
    await prisma.catalogProduct.create({
      data: {
        id: 'prod',
        categoryId: 'cat',
        name: 'P',
        slug: 'p',
        searchText: 'p',
        variants: {
          create: ['v1', 'v2', 'v3'].map((id) => ({
            id,
            sku: id,
            name: id,
            priceAmount: 100,
          })),
        },
      },
    });
  });
  beforeEach(() => prisma.cartItem.deleteMany());
  afterAll(async () => {
    await prisma?.$disconnect();
    vi.unstubAllEnvs();
    await database?.drop();
  });

  it('returns and saves lines in the order they were added', async () => {
    await add('an', 'v2');
    const lines = await add('an', 'v1', 3, later);
    expect(lines).toEqual([
      { ...item('v2'), addedAt: now },
      { ...item('v1', 3), addedAt: later },
    ]);
    expect(await carts.list('an')).toEqual(lines);
    expect(await carts.list('binh')).toEqual([]);
  });

  it('keeps the order of lines merged at once', async () => {
    await carts.change('an', (lines) =>
      mergeItems(lines, [item('v3'), item('v1'), item('v2')], now),
    );
    expect(await quantities('an')).toEqual([
      ['v3', 1],
      ['v1', 1],
      ['v2', 1],
    ]);
  });

  it('changes and removes only the lines concerned', async () => {
    await add('an', 'v1', 2);
    await add('an', 'v2', 2, later);
    await add('binh', 'v1', 5);
    await carts.change('an', (lines) => changeQuantity(lines, 'v1', 7));
    expect(await quantities('an')).toEqual([
      ['v1', 7],
      ['v2', 2],
    ]);
    await carts.change('an', (lines) => removeItem(lines, 'v1'));
    expect(await quantities('an')).toEqual([['v2', 2]]);
    expect(await quantities('binh')).toEqual([['v1', 5]]);
  });

  it('writes nothing when the change is refused', async () => {
    await add('an', 'v1');
    await expect(
      carts.change('an', (lines) => changeQuantity(lines, 'v2', 3)),
    ).rejects.toThrow(CartItemNotFoundError);
    expect(await quantities('an')).toEqual([['v1', 1]]);
  });

  it('loses none of 20 additions made at the same time', async () => {
    await Promise.all(
      Array.from({ length: 20 }, (_, i) => add('an', i % 2 ? 'v1' : 'v2')),
    );
    expect(new Map((await quantities('an')) as [string, number][])).toEqual(
      new Map([
        ['v1', 10],
        ['v2', 10],
      ]),
    );
  });

  describe('removeCartLines', () => {
    beforeEach(async () => {
      for (const user of ['an', 'binh']) {
        await add(user, 'v1');
        await add(user, 'v2', 1, later);
      }
    });

    it('takes the ordered variants out of that buyer’s cart only', async () => {
      await prisma.$transaction((tx) => removeCartLines(tx, 'an', ['v1', 'v3']));
      expect(await quantities('an')).toEqual([['v2', 1]]);
      expect(await quantities('binh')).toHaveLength(2);
    });

    it('is undone with the transaction it runs in', async () => {
      await expect(
        prisma.$transaction(async (tx) => {
          await removeCartLines(tx, 'an', ['v1']);
          throw new Error('order refused');
        }),
      ).rejects.toThrow('order refused');
      expect(await quantities('an')).toHaveLength(2);
    });
  });
});
