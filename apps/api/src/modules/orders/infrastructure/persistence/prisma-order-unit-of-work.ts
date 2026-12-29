import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../platform/database/generated/client.js';
import { PrismaService } from '../../../../platform/database/prisma.service.js';
import { isWriteConflict } from '../../../../platform/database/write-conflict.js';
import { removeCartLines } from '../../../cart/contracts/cart.persistence.js';
import { findActiveAccount } from '../../../identity/contracts/identity.persistence.js';
import { reservationsInTransaction } from '../../../inventory/contracts/inventory.persistence.js';
import { findShopState } from '../../../shops/contracts/shops.persistence.js';
import type {
  OrderRepositories,
  OrderUnitOfWork,
} from '../../application/ports/order-unit-of-work.js';
import {
  OrderConflictError,
  OrderVersionConflictError,
} from '../../domain/errors/order.errors.js';
import { PrismaOrderReviewStore } from './prisma-order-review.store.js';
import { PrismaOrderStore } from './prisma-order.store.js';

function repositories(
  db: PrismaService | Prisma.TransactionClient,
): OrderRepositories {
  return {
    orders: new PrismaOrderStore(db),
    reviews: new PrismaOrderReviewStore(db),
    reservations: reservationsInTransaction(db),
    cart: {
      remove: (buyerId, variantIds) => removeCartLines(db, buyerId, variantIds),
    },
    access: {
      isActiveAccount: async (actor) =>
        (await findActiveAccount(db, actor)) !== null,
      findShopState: (shopId) => findShopState(db, shopId),
    },
  };
}

@Injectable()
export class PrismaOrderUnitOfWork implements OrderUnitOfWork {
  constructor(private readonly prisma: PrismaService) {}

  async run<T>(work: (tx: OrderRepositories) => Promise<T>): Promise<T> {
    try {
      return await this.prisma.$transaction((tx) => work(repositories(tx)));
    } catch (error) {
      if (isWriteConflict(error))
        throw new OrderVersionConflictError('Hệ thống đơn hàng đang bận');
      if ((error as { code?: unknown } | null)?.code === 'P2002')
        throw new OrderConflictError();
      throw error;
    }
  }

  read<T>(work: (tx: OrderRepositories) => Promise<T>): Promise<T> {
    return work(repositories(this.prisma));
  }
}
