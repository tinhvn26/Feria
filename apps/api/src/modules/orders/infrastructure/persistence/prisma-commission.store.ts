import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../platform/database/generated/client.js';
import { PrismaService } from '../../../../platform/database/prisma.service.js';
import { findShopNames } from '../../../shops/contracts/shops.persistence.js';
import type {
  CommissionFilter,
  CommissionPaymentRecord,
  CommissionStore,
} from '../../application/ports/commission.store.js';

interface Row {
  shopId: string;
  month: string;
  orders: bigint;
  goodsAmount: bigint;
  commissionAmount: bigint;
  collectedAt: Date | null;
}

function bills(filter: CommissionFilter): Prisma.Sql {
  const when = (value: unknown, condition: Prisma.Sql) =>
    value === undefined ? Prisma.empty : condition;
  return Prisma.sql`
    SELECT b.*, p."collectedAt"
    FROM (
      SELECT "shopId", to_char("deliveredAt" + interval '7 hours', 'YYYY-MM') AS "month",
             COUNT(*) AS "orders", SUM("subtotalAmount") AS "goodsAmount",
             SUM("commissionAmount") AS "commissionAmount"
      FROM "Order"
      WHERE "status" = 'DELIVERED' AND "commissionAmount" > 0
        ${when(filter.shopId, Prisma.sql`AND "shopId" = ${filter.shopId}`)}
      GROUP BY 1, 2
    ) b
    LEFT JOIN "CommissionPayment" p ON p."shopId" = b."shopId" AND p."month" = b."month"
    WHERE TRUE
      ${when(filter.month, Prisma.sql`AND b."month" = ${filter.month}`)}
      ${when(filter.before, Prisma.sql`AND b."month" < ${filter.before}`)}
      ${when(filter.from, Prisma.sql`AND b."month" >= ${filter.from}`)}
      ${when(filter.collected, Prisma.sql`AND (p."collectedAt" IS NOT NULL) = ${filter.collected}`)}`;
}

@Injectable()
export class PrismaCommissionStore implements CommissionStore {
  constructor(private readonly prisma: PrismaService) {}

  async list(filter: CommissionFilter, page: number, limit: number) {
    const [rows, [{ total }]] = await Promise.all([
      this.prisma.$queryRaw<Row[]>(Prisma.sql`
        ${bills(filter)}
        ORDER BY b."month" DESC, b."commissionAmount" DESC, b."shopId"
        LIMIT ${limit} OFFSET ${(page - 1) * limit}`),
      this.prisma.$queryRaw<[{ total: bigint }]>(
        Prisma.sql`SELECT COUNT(*) AS "total" FROM (${bills(filter)}) t`,
      ),
    ]);
    const names = await findShopNames(
      this.prisma,
      rows.map((row) => row.shopId),
    );
    return {
      items: rows.map((row) => ({
        shopId: row.shopId,
        shopName: names.get(row.shopId) ?? '',
        month: row.month,
        orders: Number(row.orders),
        goodsAmount: Number(row.goodsAmount),
        commissionAmount: Number(row.commissionAmount),
        collectedAt: row.collectedAt,
      })),
      total: Number(total),
    };
  }

  async amount(filter: CommissionFilter) {
    const [{ amount }] = await this.prisma.$queryRaw<
      [{ amount: Prisma.Decimal | bigint | null }]
    >(
      Prisma.sql`SELECT SUM(t."commissionAmount") AS "amount" FROM (${bills(filter)}) t`,
    );
    return Number(amount ?? 0);
  }

  async collect(payment: CommissionPaymentRecord) {
    await this.prisma.commissionPayment.createMany({
      data: { ...payment, amount: BigInt(payment.amount) },
      skipDuplicates: true,
    });
  }
}
