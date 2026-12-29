import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../platform/database/generated/client.js';
import { PrismaService } from '../../../../platform/database/prisma.service.js';
import { isWriteConflict } from '../../../../platform/database/write-conflict.js';
import { findActiveAccount } from '../../../identity/contracts/identity.persistence.js';
import { findShopState } from '../../../shops/contracts/shops.persistence.js';
import type {
  InventoryRepositories,
  InventoryUnitOfWork,
} from '../../application/ports/inventory-unit-of-work.js';
import { InventoryConflictError } from '../../domain/errors/inventory.errors.js';
import { translateStorageError } from './prisma-errors.js';
import { PrismaReservationRepository } from './prisma-reservation.repository.js';
import { PrismaStockRepository } from './prisma-stock.repository.js';
import {
  PrismaWarehouseRepository,
  type InventoryDatabase,
} from './prisma-warehouse.repository.js';

export function inventoryRepositories(
  db: InventoryDatabase,
): InventoryRepositories {
  return {
    warehouses: new PrismaWarehouseRepository(db),
    stocks: new PrismaStockRepository(db),
    reservations: new PrismaReservationRepository(db),
    access: {
      isActiveAccount: async (actor) =>
        (await findActiveAccount(db, actor)) !== null,
      findShopState: (shopId) => findShopState(db, shopId),
    },
  };
}

@Injectable()
export class PrismaInventoryUnitOfWork implements InventoryUnitOfWork {
  constructor(private readonly prisma: PrismaService) {}

  run<T>(work: (repositories: InventoryRepositories) => Promise<T>): Promise<T> {
    return this.transaction(work);
  }

  runInTurn<T>(work: (repositories: InventoryRepositories) => Promise<T>): Promise<T> {
    return this.transaction(work, {
      isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
    });
  }

  read<T>(work: (repositories: InventoryRepositories) => Promise<T>): Promise<T> {
    return work(inventoryRepositories(this.prisma));
  }

  private async transaction<T>(
    work: (repositories: InventoryRepositories) => Promise<T>,
    options?: { isolationLevel: Prisma.TransactionIsolationLevel },
  ): Promise<T> {
    try {
      return await this.prisma.$transaction(
        (tx) => work(inventoryRepositories(tx)),
        options,
      );
    } catch (error) {
      if (isWriteConflict(error))
        throw new InventoryConflictError('Hệ thống tồn kho đang bận');
      return translateStorageError(error, () => new InventoryConflictError());
    }
  }
}
