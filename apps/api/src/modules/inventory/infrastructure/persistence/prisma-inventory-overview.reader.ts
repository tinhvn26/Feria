import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../platform/database/generated/client.js';
import { PrismaService } from '../../../../platform/database/prisma.service.js';
import type {
  InventoryOverviewFilter,
  InventoryOverviewReader,
  InventoryOverviewRow,
} from '../../application/ports/inventory-overview.reader.js';

type Row = Omit<InventoryOverviewRow, 'onHand' | 'reserved' | 'available'> & {
  onHand: bigint | number;
  reserved: bigint | number;
};

@Injectable()
export class PrismaInventoryOverviewReader implements InventoryOverviewReader {
  constructor(private readonly prisma: PrismaService) {}

  async overview(filter: InventoryOverviewFilter) {
    const available = Prisma.sql`COALESCE(SUM(st."onHand" - st."reserved"), 0)`;
    const grouped = Prisma.sql`
      FROM "CatalogVariant" v
      JOIN "CatalogProduct" p ON p."id" = v."productId" AND p."status" = 'PUBLISHED'
      JOIN "Shop" s ON s."id" = p."shopId"
      LEFT JOIN ("InventoryStock" st
        JOIN "InventoryWarehouse" w ON w."id" = st."warehouseId" AND w."isActive" = true)
        ON st."variantId" = v."id"
      WHERE v."isActive" = true
        ${filter.shopId === undefined ? Prisma.empty : Prisma.sql`AND s."id" = ${filter.shopId}`}
      GROUP BY v."id", p."id", s."id"
      ${filter.maxAvailable === undefined ? Prisma.empty : Prisma.sql`HAVING ${available} <= ${filter.maxAvailable}`}`;
    const [rows, [count]] = await Promise.all([
      this.prisma.$queryRaw<Row[]>(Prisma.sql`
        SELECT v."id" AS "variantId", v."sku", v."name" AS "variantName",
               p."id" AS "productId", p."name" AS "productName", p."slug" AS "productSlug",
               s."id" AS "shopId", s."name" AS "shopName", s."status" AS "shopStatus",
               COALESCE(SUM(st."onHand"), 0) AS "onHand", COALESCE(SUM(st."reserved"), 0) AS "reserved"
        ${grouped}
        ORDER BY ${available}, p."name", v."id"
        LIMIT ${filter.limit} OFFSET ${(filter.page - 1) * filter.limit}`),
      this.prisma.$queryRaw<Array<{ total: bigint }>>(
        Prisma.sql`SELECT COUNT(*) AS "total" FROM (SELECT v."id" ${grouped}) t`,
      ),
    ]);
    const items = rows.map((row) => {
      const onHand = Number(row.onHand);
      const reserved = Number(row.reserved);
      return { ...row, onHand, reserved, available: onHand - reserved };
    });
    return { items, total: Number(count.total) };
  }
}
