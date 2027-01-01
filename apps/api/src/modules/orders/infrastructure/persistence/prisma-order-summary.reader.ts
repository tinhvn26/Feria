import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../platform/database/generated/client.js';
import { PrismaService } from '../../../../platform/database/prisma.service.js';
import type {
  DailyOrders,
  OrderSummaryReader,
} from '../../application/ports/order-summary.reader.js';

type Row = { date: string } & Record<Exclude<keyof DailyOrders, 'date'>, bigint>;

const day = (column: Prisma.Sql) =>
  Prisma.sql`to_char(${column} + interval '7 hours', 'YYYY-MM-DD')`;

@Injectable()
export class PrismaOrderSummaryReader implements OrderSummaryReader {
  constructor(private readonly prisma: PrismaService) {}

  async daily(since: Date, shopId?: string) {
    const from = Prisma.sql`${since.toISOString()}::timestamptz AT TIME ZONE 'UTC'`;
    const shop =
      shopId === undefined
        ? Prisma.empty
        : Prisma.sql`AND "shopId" = ${shopId}`;
    const rows = await this.prisma.$queryRaw<Row[]>(Prisma.sql`
      SELECT "date", SUM("placed") AS "placed", SUM("delivered") AS "delivered",
             SUM("amount") AS "revenueAmount"
      FROM (
        SELECT ${day(Prisma.sql`"createdAt"`)} AS "date", 1 AS "placed", 0 AS "delivered", 0 AS "amount"
        FROM "Order" WHERE "createdAt" >= ${from} ${shop}
        UNION ALL
        SELECT ${day(Prisma.sql`"deliveredAt"`)}, 0, 1, "subtotalAmount"
        FROM "Order" WHERE "deliveredAt" >= ${from} ${shop}
      ) o
      GROUP BY "date"`);
    return rows.map((row) => ({
      date: row.date,
      placed: Number(row.placed),
      delivered: Number(row.delivered),
      revenueAmount: Number(row.revenueAmount),
    }));
  }

  async countByStatus(shopId?: string) {
    const rows = await this.prisma.order.groupBy({
      by: ['status'],
      where: { shopId },
      _count: true,
    });
    return Object.fromEntries(rows.map((row) => [row.status, row._count]));
  }
}
