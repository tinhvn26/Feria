import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  createTestDatabase,
  type TestDatabase,
} from '../../../../../test/support/database.js';
import { PrismaService } from '../../../../platform/database/prisma.service.js';
import { ShopAccessDeniedError } from '../../../shops/contracts/shops.api.js';
import { CommissionService } from '../../application/commission/commission.service.js';
import {
  OrderAccessDeniedError,
  OrderNotFoundError,
  OrderStateError,
  OrderValidationError,
} from '../../domain/errors/order.errors.js';
import { PrismaCommissionStore } from './prisma-commission.store.js';

describe('Commission', () => {
  let prisma: PrismaService;
  let database: TestDatabase;
  let service: CommissionService;
  let now = new Date('2027-02-10T03:00:00.000Z');
  const admin = { userId: 'admin', role: 'ADMIN' as const };
  const seller = { userId: 'seller', role: 'CUSTOMER' as const };
  const all = { kind: 'admin' } as const;
  const mine = { kind: 'shop', shopId: 'mine' } as const;
  const requireManageable = vi.fn(async (_shopId: string) => undefined);

  beforeAll(async () => {
    database = await createTestDatabase();
    vi.stubEnv('DATABASE_URL', database.url);
    prisma = new PrismaService();
    await prisma.$connect();
    service = new CommissionService(
      new PrismaCommissionStore(prisma),
      { requireManageable, assertSellable: async () => undefined },
      { now: () => now },
    );
    for (const id of ['admin', 'seller'])
      await prisma.user.create({
        data: {
          id,
          emailNormalized: `${id}@example.com`,
          fullName: id,
          passwordHash: 'h',
        },
      });
    for (const id of ['mine', 'theirs'])
      await prisma.shop.create({
        data: { id, name: `Shop ${id}`, slug: id, ownerId: 'seller' },
      });
    await prisma.orderCheckout.create({
      data: {
        id: 'co',
        buyerId: 'seller',
        idempotencyKey: 'key-12345',
        requestHash: 'h',
      },
    });
    const order = async (
      id: string,
      shopId: string | null,
      goods: number,
      fee: number,
      deliveredAt: string | null,
    ) => {
      const delivered = deliveredAt && new Date(deliveredAt);
      await prisma.order.create({
        data: {
          id,
          checkoutId: 'co',
          buyerId: 'seller',
          shopId,
          reservationId: `res-${id}`,
          status: delivered ? 'DELIVERED' : 'PLACED',
          subtotalAmount: goods,
          commissionAmount: fee,
          recipientName: 'An',
          phoneNumber: '0900000000',
          addressLine: '1 Main Street',
          createdAt: new Date('2026-11-01T00:00:00.000Z'),
          ...(delivered && {
            confirmedAt: delivered,
            shippedAt: delivered,
            deliveredAt: delivered,
          }),
        },
      });
    };
    // 17:00 UTC is midnight in Vietnam.
    await order(
      'dec',
      'mine',
      2_000_000_000,
      100_000_000,
      '2026-12-31T16:59:59.999Z',
    );
    await order('jan-1', 'mine', 200_000, 10_000, '2026-12-31T17:00:00.000Z');
    await order('jan-2', 'mine', 100_000, 5_000, '2027-01-31T16:59:59.999Z');
    await order('feb', 'mine', 60_000, 3_000, '2027-01-31T17:00:00.000Z');
    await order('jan-3', 'theirs', 400_000, 20_000, '2027-01-15T00:00:00.000Z');
    await order('open', 'mine', 900_000, 45_000, null);
    await order('platform', null, 900_000, 0, '2027-01-15T00:00:00.000Z');
    await order(
      'before-commission',
      'mine',
      900_000,
      0,
      '2027-01-15T00:00:00.000Z',
    );
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    vi.unstubAllEnvs();
    await database?.drop();
  });

  const bill = (shopId: string, month: string) => ({
    shopId,
    shopName: `Shop ${shopId}`,
    month,
  });

  it('bills a shop for the orders delivered in each Vietnamese month', async () => {
    const page = await service.list(mine, {}, seller);
    expect(requireManageable).toHaveBeenLastCalledWith('mine', seller);
    expect(page).toEqual({
      items: [
        {
          ...bill('mine', '2027-02'),
          orders: 1,
          goodsAmount: 60_000,
          commissionAmount: 3_000,
          status: 'OPEN',
          collectedAt: null,
        },
        {
          ...bill('mine', '2027-01'),
          orders: 2,
          goodsAmount: 300_000,
          commissionAmount: 15_000,
          status: 'DUE',
          collectedAt: null,
        },
        {
          ...bill('mine', '2026-12'),
          orders: 1,
          goodsAmount: 2_000_000_000,
          commissionAmount: 100_000_000,
          status: 'DUE',
          collectedAt: null,
        },
      ],
      total: 3,
      page: 1,
      limit: 20,
      pages: 1,
      dueAmount: 100_015_000,
    });
  });

  it('lists every shop for administrators, the largest debt of a month first', async () => {
    const page = await service.list(all, { status: 'DUE', limit: 2 }, admin);
    expect(page).toMatchObject({
      items: [bill('theirs', '2027-01'), bill('mine', '2027-01')],
      total: 3,
      pages: 2,
      dueAmount: 100_035_000,
    });
    await expect(
      service.list(all, { status: 'OPEN' }, admin),
    ).resolves.toMatchObject({ items: [bill('mine', '2027-02')], total: 1 });
    await expect(
      service.list(all, { status: 'LATE' }, admin),
    ).rejects.toBeInstanceOf(OrderValidationError);
  });

  it('keeps other people out', async () => {
    await expect(service.list(all, {}, seller)).rejects.toBeInstanceOf(
      OrderAccessDeniedError,
    );
    await expect(
      service.collect('mine', '2027-01', seller),
    ).rejects.toBeInstanceOf(OrderAccessDeniedError);
    requireManageable.mockRejectedValueOnce(new ShopAccessDeniedError());
    await expect(service.list(mine, {}, seller)).rejects.toBeInstanceOf(
      ShopAccessDeniedError,
    );
    expect(await prisma.commissionPayment.count()).toBe(0);
  });

  it('marks an ended month as collected once', async () => {
    await expect(
      service.collect('mine', '2027-02', admin),
    ).rejects.toBeInstanceOf(OrderStateError);
    await expect(
      service.collect('mine', '2026-10', admin),
    ).rejects.toBeInstanceOf(OrderNotFoundError);

    const collectedAt = now;
    const first = await service.collect('mine', '2026-12', admin);
    expect(first).toMatchObject({
      ...bill('mine', '2026-12'),
      commissionAmount: 100_000_000,
      status: 'COLLECTED',
      collectedAt,
    });
    now = new Date('2027-02-11T03:00:00.000Z');
    const again = await Promise.all([
      service.collect('mine', '2026-12', admin),
      service.collect('mine', '2026-12', admin),
    ]);
    expect(again).toEqual([first, first]);

    expect(await prisma.commissionPayment.findMany()).toEqual([
      {
        shopId: 'mine',
        month: '2026-12',
        amount: 100_000_000n,
        collectedBy: 'admin',
        collectedAt,
      },
    ]);
    await expect(service.list(mine, {}, seller)).resolves.toMatchObject({
      dueAmount: 15_000,
      total: 3,
    });
    await expect(
      service.list(all, { status: 'COLLECTED' }, admin),
    ).resolves.toMatchObject({
      items: [bill('mine', '2026-12')],
      total: 1,
      dueAmount: 35_000,
    });
  });

  it('refuses impossible amounts and months in the database', async () => {
    const order = (data: object) =>
      prisma.order.update({ where: { id: 'feb' }, data });
    await expect(order({ commissionAmount: -1 })).rejects.toThrow();
    await expect(order({ commissionAmount: 60_001 })).rejects.toThrow();
    const payment = (month: string, amount: bigint) =>
      prisma.commissionPayment.create({
        data: {
          shopId: 'mine',
          month,
          amount,
          collectedBy: 'admin',
          collectedAt: now,
        },
      });
    await expect(payment('2027-13', 1n)).rejects.toThrow();
    await expect(payment('2027-01', 0n)).rejects.toThrow();
  });
});
