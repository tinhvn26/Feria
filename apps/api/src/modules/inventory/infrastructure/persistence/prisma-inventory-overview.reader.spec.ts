import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  createTestDatabase,
  type TestDatabase,
} from '../../../../../test/support/database.js';
import { PrismaService } from '../../../../platform/database/prisma.service.js';
import { PrismaInventoryOverviewReader } from './prisma-inventory-overview.reader.js';

describe('PrismaInventoryOverviewReader', () => {
  let prisma: PrismaService;
  let database: TestDatabase;
  let reader: PrismaInventoryOverviewReader;
  const s1 = randomUUID();
  const s2 = randomUUID();
  const ids = (rows: { variantId: string }[]) => rows.map((r) => r.variantId);

  beforeAll(async () => {
    database = await createTestDatabase();
    vi.stubEnv('DATABASE_URL', database.url);
    prisma = new PrismaService();
    await prisma.$connect();
    reader = new PrismaInventoryOverviewReader(prisma);

    await prisma.user.create({
      data: {
        id: 'owner',
        emailNormalized: 'o@example.com',
        fullName: 'Owner',
        passwordHash: 'h',
        role: 'EMPLOYER',
      },
    });
    await prisma.shop.create({
      data: { id: s1, name: 'An', slug: 'an', ownerId: 'owner' },
    });
    await prisma.shop.create({
      data: {
        id: s2,
        name: 'Bình',
        slug: 'binh',
        ownerId: 'owner',
        status: 'SUSPENDED',
      },
    });
    await prisma.catalogCategory.create({
      data: { id: 'cat', name: 'Cat', slug: 'cat' },
    });
    const product = (id: string, shopId: string | null, status: string) =>
      prisma.catalogProduct.create({
        data: { id, categoryId: 'cat', shopId, name: id, slug: id, status },
      });
    await product('p1', s1, 'PUBLISHED');
    await product('p2', s2, 'PUBLISHED');
    await product('p3', s1, 'DRAFT');
    await product('p4', null, 'PUBLISHED');
    for (const [id, productId, isActive] of [
      ['a', 'p1', true],
      ['b', 'p1', true],
      ['c', 'p1', true],
      ['x', 'p1', false],
      ['d', 'p2', true],
      ['e', 'p3', true],
      ['f', 'p4', true],
    ] as const)
      await prisma.catalogVariant.create({
        data: { id, productId, sku: id, name: id, priceAmount: 1000, isActive },
      });
    const warehouse = (id: string, shopId: string, isActive: boolean) =>
      prisma.inventoryWarehouse.create({
        data: { id, shopId, name: id, code: id, isActive },
      });
    await warehouse('w1', s1, true);
    await warehouse('w-off', s1, false);
    await warehouse('w2', s2, true);
    const stock = (warehouseId: string, variantId: string, onHand: number, reserved = 0) =>
      prisma.inventoryStock.create({
        data: { id: randomUUID(), warehouseId, variantId, onHand, reserved },
      });
    await stock('w1', 'a', 5, 2);
    await stock('w-off', 'c', 9);
    await stock('w1', 'x', 0);
    await stock('w2', 'd', 1);
  }, 30000);

  afterAll(async () => {
    await prisma?.$disconnect();
    await database?.drop();
    vi.unstubAllEnvs();
  });

  it('lists active variants of published shop products, lowest available first', async () => {
    const result = await reader.overview({ page: 1, limit: 20 });
    expect(ids(result.items)).toEqual(['b', 'c', 'd', 'a']);
    expect(result.items.map((r) => r.available)).toEqual([0, 0, 1, 3]);
    expect(result.items[3]).toMatchObject({
      productName: 'p1',
      productSlug: 'p1',
      shopId: s1,
      shopName: 'An',
      onHand: 5,
      reserved: 2,
    });
    expect(result.items[2]).toMatchObject({ shopName: 'Bình', shopStatus: 'SUSPENDED' });
    expect(result.total).toBe(4);
    expect(typeof result.total).toBe('number');
    expect(typeof result.items[0].onHand).toBe('number');
  });

  it('filters by maxAvailable, including zero', async () => {
    const result = await reader.overview({ maxAvailable: 0, page: 1, limit: 20 });
    expect(ids(result.items)).toEqual(['b', 'c']);
    expect(result.total).toBe(2);
  });

  it('filters by shop, and an unknown shop gives an empty page', async () => {
    expect(ids((await reader.overview({ shopId: s2, page: 1, limit: 20 })).items)).toEqual(['d']);
    await expect(
      reader.overview({ shopId: randomUUID(), page: 1, limit: 20 }),
    ).resolves.toEqual({ items: [], total: 0 });
  });

  it('pages', async () => {
    const result = await reader.overview({ page: 2, limit: 2 });
    expect(ids(result.items)).toEqual(['d', 'a']);
    expect(result.total).toBe(4);
  });
});
