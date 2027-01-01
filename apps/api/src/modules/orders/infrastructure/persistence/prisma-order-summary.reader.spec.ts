import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  createTestDatabase,
  type TestDatabase,
} from '../../../../../test/support/database.js';
import type { Prisma } from '../../../../platform/database/generated/client.js';
import { PrismaService } from '../../../../platform/database/prisma.service.js';
import { OrderSummaryService } from '../../application/summary/order-summary.service.js';
import { OrderAccessDeniedError } from '../../domain/errors/order.errors.js';
import { ShopAccessDeniedError } from '../../../shops/contracts/shops.api.js';
import { PrismaOrderSummaryReader } from './prisma-order-summary.reader.js';

describe('Order summary', () => {
  let prisma: PrismaService;
  let database: TestDatabase;
  let service: OrderSummaryService;
  const now = new Date('2026-12-03T10:00:00.000Z');
  const admin = { userId: 'admin', role: 'ADMIN' as const };
  const all = { kind: 'admin' } as const;
  const mine = { kind: 'shop', shopId: 'mine' } as const;
  const requireManageable = vi.fn(async (_shopId: string) => undefined);

  beforeAll(async () => {
    database = await createTestDatabase();
    vi.stubEnv('DATABASE_URL', database.url);
    prisma = new PrismaService();
    await prisma.$connect();
    service = new OrderSummaryService(
      new PrismaOrderSummaryReader(prisma),
      { requireManageable, assertSellable: async () => undefined },
      { now: () => now },
    );
    await prisma.user.create({
      data: {
        id: 'buyer',
        emailNormalized: 'b@example.com',
        fullName: 'Buyer',
        passwordHash: 'h',
        role: 'CUSTOMER',
      },
    });
    for (const id of ['mine', 'theirs'])
      await prisma.shop.create({
        data: { id, name: id, slug: id, ownerId: 'buyer' },
      });
    await prisma.orderCheckout.create({
      data: {
        id: 'co',
        buyerId: 'buyer',
        idempotencyKey: 'key-12345',
        requestHash: 'h',
      },
    });
    const order = (
      id: string,
      createdAt: string,
      deliveredAt?: string,
      changes: Partial<Prisma.OrderUncheckedCreateInput> = {},
    ) =>
      prisma.order.create({
        data: {
          id,
          checkoutId: 'co',
          buyerId: 'buyer',
          reservationId: `res-${id}`,
          status: deliveredAt ? 'DELIVERED' : 'PLACED',
          subtotalAmount: 2_000_000_000,
          recipientName: 'An',
          phoneNumber: '0900000000',
          addressLine: '1 Main Street',
          createdAt: new Date(createdAt),
          ...(deliveredAt && {
            confirmedAt: new Date(createdAt),
            shippedAt: new Date(createdAt),
            deliveredAt: new Date(deliveredAt),
          }),
          ...changes,
        },
      });
    // 17:00 UTC is midnight in Vietnam.
    await order('before', '2026-11-30T16:59:59.999Z');
    await order('first', '2026-11-30T17:00:00.000Z', undefined, {
      shopId: 'theirs',
    });
    await order('late', '2026-12-01T16:59:59.999Z', '2026-12-02T17:00:00.000Z', {
      shopId: 'mine',
    });
    await order('old', '2026-11-01T00:00:00.000Z', '2026-12-03T05:00:00.000Z', {
      shopId: 'theirs',
    });
    await order('refused', '2026-11-01T00:00:00.000Z', undefined, {
      status: 'RETURNED',
      returnReason: 'Khách không nhận',
      returnedAt: new Date('2026-12-03T05:00:00.000Z'),
    });
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    vi.unstubAllEnvs();
    await database?.drop();
  });

  it('counts orders by the Vietnamese day and money by the delivery day', async () => {
    expect(await service.summary(all, 3, admin)).toEqual({
      days: [
        { date: '2026-12-01', placed: 2, delivered: 0, revenueAmount: 0 },
        { date: '2026-12-02', placed: 0, delivered: 0, revenueAmount: 0 },
        {
          date: '2026-12-03',
          placed: 0,
          delivered: 2,
          revenueAmount: 4_000_000_000,
        },
      ],
      byStatus: {
        PLACED: 2,
        CONFIRMED: 0,
        SHIPPED: 0,
        DELIVERED: 2,
        CANCELLED: 0,
        RETURNED: 1,
      },
    });
  });

  it("gives a seller the shop's own orders only", async () => {
    const seller = { userId: 'buyer', role: 'CUSTOMER' as const };
    const summary = await service.summary(mine, 3, seller);
    expect(requireManageable).toHaveBeenLastCalledWith('mine', seller);
    expect(summary.days).toEqual([
      { date: '2026-12-01', placed: 1, delivered: 0, revenueAmount: 0 },
      { date: '2026-12-02', placed: 0, delivered: 0, revenueAmount: 0 },
      {
        date: '2026-12-03',
        placed: 0,
        delivered: 1,
        revenueAmount: 2_000_000_000,
      },
    ]);
    expect(summary.byStatus).toMatchObject({ PLACED: 0, DELIVERED: 1, RETURNED: 0 });
  });

  it('keeps the whole marketplace for administrators and a shop for its owner', async () => {
    const stranger = { userId: 'x', role: 'CUSTOMER' as const };
    await expect(service.summary(all, 3, stranger)).rejects.toBeInstanceOf(
      OrderAccessDeniedError,
    );
    requireManageable.mockRejectedValueOnce(new ShopAccessDeniedError());
    await expect(service.summary(mine, 3, stranger)).rejects.toBeInstanceOf(
      ShopAccessDeniedError,
    );
  });
});
