import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../platform/database/generated/client.js';
import { PrismaService } from '../../../../platform/database/prisma.service.js';
import { lockAccount } from '../../../identity/contracts/identity.persistence.js';
import type { CartRepository } from '../../application/ports/cart.repository.js';
import type { CartLine } from '../../domain/entities/cart.js';
import { removeCartLines } from './cart.persistence.js';

async function findLines(
  db: Prisma.TransactionClient,
  userId: string,
): Promise<CartLine[]> {
  const items = await db.cartItem.findMany({
    where: { userId },
    orderBy: [{ createdAt: 'asc' }, { variantId: 'asc' }],
  });
  return items.map((item) => ({
    variantId: item.variantId,
    quantity: item.quantity,
    addedUnitPriceAmount: item.addedUnitPriceAmount,
    addedAt: item.createdAt,
  }));
}

@Injectable()
export class PrismaCartRepository implements CartRepository {
  constructor(private readonly prisma: PrismaService) {}

  list(userId: string): Promise<CartLine[]> {
    return findLines(this.prisma, userId);
  }

  change(userId: string, change: (lines: CartLine[]) => CartLine[]): Promise<CartLine[]> {
    return this.prisma.$transaction(
      async (tx) => {
        await lockAccount(tx, userId);
        const before = await findLines(tx, userId);
        const after = change(before);

        const replaced = before.filter((line) => !after.includes(line));
        const written = after.filter((line) => !before.includes(line));
        await removeCartLines(
          tx,
          userId,
          replaced.map((line) => line.variantId),
        );
        await tx.cartItem.createMany({
          data: written.map((line) => ({
            userId,
            variantId: line.variantId,
            quantity: line.quantity,
            addedUnitPriceAmount: line.addedUnitPriceAmount,
            createdAt: line.addedAt,
          })),
        });
        return after;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }
}
