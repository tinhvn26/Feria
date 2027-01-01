import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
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
import { PrismaCartRepository } from '../../../cart/infrastructure/persistence/prisma-cart.repository.js';
import { addItem } from '../../../cart/domain/entities/cart.js';
import type { CatalogQuoteRequest } from '../../../catalog/contracts/catalog-pricing.api.js';
import { InventoryReservationService } from '../../../inventory/application/reservations/inventory-reservation.service.js';
import { PrismaInventoryUnitOfWork } from '../../../inventory/infrastructure/persistence/prisma-inventory-unit-of-work.js';
import { OrderBuyerService } from '../../application/buyer/order-buyer.service.js';
import { OrderCheckoutService } from '../../application/checkout/order-checkout.service.js';
import { OrderFulfilmentService } from '../../application/fulfilment/order-fulfilment.service.js';
import type { FulfilmentScope } from '../../application/shared/fulfilment-scope.js';
import {
  OrderOutOfStockError,
  OrderVersionConflictError,
} from '../../domain/errors/order.errors.js';
import { PrismaOrderUnitOfWork } from './prisma-order-unit-of-work.js';

const buyer = { userId: 'buyer', role: 'CUSTOMER' as const };
const seller = { userId: 'owner', role: 'EMPLOYER' as const };
const shop: FulfilmentScope = { kind: 'shop', shopId: 'shop-1' };

async function quoteImpl({ lines }: CatalogQuoteRequest) {
  const quoted = lines.map(({ variantId, quantity }) => ({
    variantId,
    productId: 'prod-1',
    shopId: 'shop-1',
    productName: 'P',
    variantName: variantId,
    sku: variantId.toUpperCase(),
    imageUrl: null,
    quantity,
    unitPriceAmount: 1000,
    lineTotalAmount: 1000 * quantity,
    currency: 'VND' as const,
    productVersion: 0,
  }));
  return {
    lines: quoted,
    totalAmount: quoted.reduce((sum, line) => sum + line.lineTotalAmount, 0),
    currency: 'VND' as const,
    quotedAt: new Date(),
  };
}

describe('Orders and stock in one transaction', () => {
  let prisma: PrismaService;
  let database: TestDatabase;
  let unitOfWork: PrismaOrderUnitOfWork;
  let inventory: InventoryReservationService;
  let checkout: OrderCheckoutService;
  let buyers: OrderBuyerService;
  let fulfilment: OrderFulfilmentService;
  const quote = vi.fn(quoteImpl);
  const ids = { next: () => randomUUID() };
  const clock = { now: () => new Date() };

  async function stock(variantId: string, warehouseId: string, onHand: number) {
    await prisma.catalogVariant.upsert({
      where: { id: variantId },
      update: {},
      create: {
        id: variantId,
        productId: 'prod-1',
        sku: variantId.toUpperCase(),
        name: variantId,
        priceAmount: 1000,
      },
    });
    await prisma.inventoryStock.create({
      data: {
        id: `${warehouseId}-${variantId}`,
        warehouseId,
        variantId,
        onHand,
      },
    });
  }

  const place = (
    lines = [{ variantId: 'v1', quantity: 2 }],
    idempotencyKey = 'checkout-key-1',
  ) =>
    checkout.place(
      {
        idempotencyKey,
        lines,
        shippingAddress: {
          recipientName: 'Nguyễn Văn An',
          phoneNumber: '0912345678',
          addressLine: '12 Lê Lợi, Q1',
        },
      },
      buyer,
    );

  /** The order's status next to the status of the stock held for it. */
  async function statuses(orderId: string) {
    const order = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
    });
    const { status } = await inventory.get(order.reservationId);
    return `${order.status}/${status}`;
  }

  function expectOneWinner(results: PromiseSettledResult<unknown>[]) {
    const lost = results.filter((result) => result.status === 'rejected');
    expect(lost).toHaveLength(1);
    expect(lost[0].reason).toBeInstanceOf(OrderVersionConflictError);
  }

  beforeAll(async () => {
    database = await createTestDatabase();
    vi.stubEnv('DATABASE_URL', database.url);
    prisma = new PrismaService();
    await prisma.$connect();
    unitOfWork = new PrismaOrderUnitOfWork(prisma);
    inventory = new InventoryReservationService(
      new PrismaInventoryUnitOfWork(prisma),
      { quote: async () => ({}) } as never,
      { ttlSeconds: 900 },
      ids,
      clock,
    );
    checkout = new OrderCheckoutService(
      unitOfWork,
      { quote },
      inventory,
      ids,
      clock,
    );
    buyers = new OrderBuyerService(unitOfWork, clock);
    fulfilment = new OrderFulfilmentService(
      unitOfWork,
      { requireManageable: async () => {}, assertSellable: async () => {} },
      clock,
    );
  });

  beforeEach(async () => {
    await prisma.orderLine.deleteMany();
    await prisma.order.deleteMany();
    await prisma.orderCheckout.deleteMany();
    await prisma.inventoryReservation.deleteMany();
    await prisma.inventoryMovement.deleteMany();
    await prisma.inventoryStock.deleteMany();
    await prisma.inventoryWarehouse.deleteMany();
    await prisma.catalogVariant.deleteMany();
    await prisma.catalogProduct.deleteMany();
    await prisma.catalogCategory.deleteMany();
    await prisma.shop.deleteMany();
    await prisma.user.deleteMany();
    for (const [id, role] of [
      ['buyer', 'CUSTOMER'],
      ['owner', 'EMPLOYER'],
    ] as const)
      await prisma.user.create({
        data: {
          id,
          emailNormalized: `${id}@example.com`,
          fullName: id,
          passwordHash: 'h',
          role,
        },
      });
    await prisma.shop.create({
      data: { id: 'shop-1', name: 'Shop', slug: 'shop', ownerId: 'owner' },
    });
    await prisma.catalogCategory.create({
      data: { id: 'cat', name: 'Cat', slug: 'cat' },
    });
    await prisma.catalogProduct.create({
      data: {
        id: 'prod-1',
        categoryId: 'cat',
        shopId: 'shop-1',
        name: 'P',
        slug: 'p',
      },
    });
    for (const [id, priority] of [
      ['wa', 1],
      ['wb', 2],
    ] as const)
      await prisma.inventoryWarehouse.create({
        data: { id, shopId: 'shop-1', name: id, code: id, priority },
      });
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    vi.unstubAllEnvs();
    await database?.drop();
  });

  it('keeps the hold when the order cannot be saved', async () => {
    await stock('v1', 'wa', 5);
    const held = await inventory.reserve({
      idempotencyKey: 'k1',
      reference: 'o1',
      lines: [{ variantId: 'v1', quantity: 2 }],
    });

    await expect(
      unitOfWork.run(async (tx) => {
        await tx.reservations.release(held.reservationId);
        throw new Error('order not saved');
      }),
    ).rejects.toThrow('order not saved');

    expect((await inventory.get(held.reservationId)).status).toBe('ACTIVE');
    expect((await prisma.inventoryStock.findFirstOrThrow()).reserved).toBe(2);
  });

  it('saves no order when the hold expires before the commit', async () => {
    await stock('v1', 'wa', 5);
    quote.mockImplementationOnce(quoteImpl).mockImplementationOnce(async (request) => {
      await prisma.inventoryReservation.updateMany({
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      return quoteImpl(request);
    });

    await expect(place()).rejects.toThrow(OrderOutOfStockError);

    expect(await prisma.order.count()).toBe(0);
    expect(await prisma.orderCheckout.count()).toBe(0);
    expect((await prisma.inventoryStock.findFirstOrThrow()).reserved).toBe(0);
  });

  it('saves the order and its confirmed hold together', async () => {
    await stock('v1', 'wa', 5);

    const result = await place();

    expect(result.created).toBe(true);
    const order = await prisma.order.findFirstOrThrow();
    expect(order).toMatchObject({ id: result.orders[0].id, status: 'PLACED' });
    expect(await inventory.get(order.reservationId)).toMatchObject({
      status: 'ALLOCATED',
      expiresAt: null,
    });
  });

  it('takes the ordered lines out of the buyer’s cart, and only those', async () => {
    await stock('v1', 'wa', 5);
    await stock('v2', 'wa', 5);
    await prisma.cartItem.createMany({
      data: [
        ['buyer', 'v1'],
        ['buyer', 'v2'],
        ['owner', 'v1'],
      ].map(([userId, variantId]) => ({
        userId,
        variantId,
        quantity: 2,
        addedUnitPriceAmount: 1000,
      })),
    });

    await place();

    const left = await prisma.cartItem.findMany({ orderBy: { userId: 'asc' } });
    expect(left.map((item) => [item.userId, item.variantId])).toEqual([
      ['buyer', 'v2'],
      ['owner', 'v1'],
    ]);
  });

  it('places the order while the buyer changes the same cart line', async () => {
    await stock('v1', 'wa', 100);
    const carts = new PrismaCartRepository(prisma);
    const add = () =>
      carts.change('buyer', (lines) =>
        addItem(
          lines,
          { variantId: 'v1', quantity: 1, addedUnitPriceAmount: 1000 },
          new Date(),
        ),
      );
    for (let round = 0; round < 10; round++) {
      await add();
      const [result] = await Promise.all([
        place(undefined, `checkout-key-${round}`),
        add(),
        add(),
      ]);
      expect(result.created).toBe(true);
    }
  }, 30_000);

  it('holds stock once for two simultaneous submits of one key', async () => {
    await stock('v1', 'wa', 5);

    const results = await Promise.all([place(), place()]);

    expect(results[0].checkoutId).toBe(results[1].checkoutId);
    expect(results.filter((result) => result.created)).toHaveLength(1);
    expect(await prisma.order.count()).toBe(1);
    expect((await prisma.inventoryStock.findFirstOrThrow()).reserved).toBe(2);
  }, 30_000);

  it('finds its own orders when their commit lands after the connection was lost', async () => {
    await stock('v1', 'wa', 5);
    const run = unitOfWork.run.bind(unitOfWork);
    let commit: Promise<unknown> | undefined;
    vi.spyOn(unitOfWork, 'run').mockImplementationOnce(async (work) => {
      await new Promise<void>((written, failed) => {
        commit = run(async (tx) => {
          const result = await work(tx);
          written();
          await delay(300);
          return result;
        });
        commit.catch(failed);
      });
      throw new Error('connection lost');
    });

    const result = await place().finally(() => commit);

    expect(result.created).toBe(true);
    expect(await statuses(result.orders[0].id)).toBe('PLACED/ALLOCATED');
  }, 30_000);

  it('keeps the order and its stock in step when a cancel races a confirm', async () => {
    await stock('v1', 'wa', 100);
    for (let round = 0; round < 10; round++) {
      const { orders } = await place(undefined, `checkout-key-${round}`);
      const [{ id }] = orders;

      expectOneWinner(
        await Promise.allSettled([
          buyers.cancel(id, { version: 0 }, buyer),
          fulfilment.confirm(shop, id, { version: 0 }, seller),
        ]),
      );
      expect(['CANCELLED/RELEASED', 'CONFIRMED/ALLOCATED']).toContain(
        await statuses(id),
      );
    }
  }, 30_000);

  it('keeps the order and its stock in step when a cancel races a shipment', async () => {
    await stock('v1', 'wa', 100);
    for (let round = 0; round < 10; round++) {
      const { orders } = await place(undefined, `checkout-key-${round}`);
      const [{ id }] = orders;
      await fulfilment.confirm(shop, id, { version: 0 }, seller);

      expectOneWinner(
        await Promise.allSettled([
          fulfilment.cancel(shop, id, { version: 1, reason: 'Lỗi' }, seller),
          fulfilment.ship(shop, id, { version: 1 }, seller),
        ]),
      );
      expect(['CANCELLED/RELEASED', 'SHIPPED/SHIPPED']).toContain(
        await statuses(id),
      );
    }
  }, 30_000);

  it('answers two simultaneous confirms with the same order', async () => {
    await stock('v1', 'wa', 5);
    const { orders } = await place();
    const [{ id }] = orders;

    const [first, second] = await Promise.all([
      fulfilment.confirm(shop, id, { version: 0 }, seller),
      fulfilment.confirm(shop, id, { version: 0 }, seller),
    ]);

    expect(first).toMatchObject({ status: 'CONFIRMED', version: 1 });
    expect(second).toEqual(first);
  }, 30_000);

  it('ships nothing when the order cannot be saved', async () => {
    await stock('v1', 'wa', 5);
    const { orders } = await place();
    const [{ id }] = orders;
    await fulfilment.confirm(shop, id, { version: 0 }, seller);

    const undo = await database.failWrites('Order', 'UPDATE');
    try {
      await expect(
        fulfilment.ship(shop, id, { version: 1 }, seller),
      ).rejects.toThrow();
    } finally {
      await undo();
    }

    expect(await statuses(id)).toBe('CONFIRMED/ALLOCATED');
    expect(await prisma.inventoryStock.findFirstOrThrow()).toMatchObject({
      onHand: 5,
      reserved: 2,
    });
    expect(
      await prisma.inventoryMovement.count({ where: { type: 'SHIP' } }),
    ).toBe(0);
  }, 30_000);

  it('puts a refused parcel back in the warehouses it left', async () => {
    await stock('v1', 'wa', 2);
    await stock('v1', 'wb', 5);
    const { orders } = await place([{ variantId: 'v1', quantity: 3 }]);
    const [{ id }] = orders;
    await fulfilment.confirm(shop, id, { version: 0 }, seller);
    await fulfilment.ship(shop, id, { version: 1 }, seller);
    const onHand = async () =>
      (
        await prisma.inventoryStock.findMany({ orderBy: { warehouseId: 'asc' } })
      ).map((row) => [row.warehouseId, row.onHand, row.reserved]);
    const shipped = await onHand();
    expect(shipped.reduce((sum, [, count]) => sum + Number(count), 0)).toBe(4);
    const takeBack = () =>
      fulfilment.takeBack(
        shop,
        id,
        { version: 2, reason: 'Khách không nhận' },
        seller,
      );

    const undo = await database.failWrites('Order', 'UPDATE');
    try {
      await expect(takeBack()).rejects.toThrow();
    } finally {
      await undo();
    }
    expect(await statuses(id)).toBe('SHIPPED/SHIPPED');
    expect(await onHand()).toEqual(shipped);

    const returned = await takeBack();
    expect(await takeBack()).toEqual(returned);

    expect(returned).toMatchObject({
      status: 'RETURNED',
      returnReason: 'Khách không nhận',
    });
    expect(await statuses(id)).toBe('RETURNED/RETURNED');
    expect(await onHand()).toEqual([
      ['wa', 2, 0],
      ['wb', 5, 0],
    ]);
    const movements = await prisma.inventoryMovement.findMany({
      where: { type: 'RETURN' },
    });
    expect(movements).toHaveLength(2);
    expect(movements.reduce((sum, row) => sum + row.onHandDelta, 0)).toBe(3);
  }, 30_000);

  it('keeps the order and its stock in step when a return races a delivery', async () => {
    await stock('v1', 'wa', 100);
    for (let round = 0; round < 10; round++) {
      const { orders } = await place(undefined, `checkout-key-${round}`);
      const [{ id }] = orders;
      await fulfilment.confirm(shop, id, { version: 0 }, seller);
      await fulfilment.ship(shop, id, { version: 1 }, seller);

      expectOneWinner(
        await Promise.allSettled([
          fulfilment.takeBack(shop, id, { version: 2, reason: 'Lỗi' }, seller),
          fulfilment.deliver(shop, id, { version: 2 }, seller),
        ]),
      );
      expect(['RETURNED/RETURNED', 'DELIVERED/SHIPPED']).toContain(
        await statuses(id),
      );
    }
  }, 30_000);

  it('places and ships a 100-line order from two warehouses', async () => {
    const lines = Array.from({ length: 100 }, (_, i) => ({
      variantId: `v${i}`,
      quantity: 1,
    }));
    for (const [i, { variantId }] of lines.entries())
      await stock(variantId, i % 2 ? 'wb' : 'wa', 5);

    const { orders } = await place(lines);
    const [{ id }] = orders;
    await fulfilment.confirm(shop, id, { version: 0 }, seller);
    await fulfilment.ship(shop, id, { version: 1 }, seller);

    expect(await statuses(id)).toBe('SHIPPED/SHIPPED');
  }, 30_000);
});
