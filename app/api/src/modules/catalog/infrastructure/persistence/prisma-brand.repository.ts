import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../platform/database/generated/client.js';
import { PrismaService } from '../../../../platform/database/prisma.service.js';
import type { Brand } from '../../domain/entities/brand.js';
import { CatalogVersionConflictError } from '../../domain/errors/catalog.errors.js';
import {
  byVietnameseName,
  rejectReferenced,
} from './catalog-persistence.shared.js';

@Injectable()
export class PrismaBrandRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listBrands(): Promise<Brand[]> {
    return byVietnameseName(
      await this.prisma.catalogBrand.findMany({
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
      }),
    );
  }
  async findBrandById(id: string): Promise<Brand | null> {
    return this.prisma.catalogBrand.findUnique({ where: { id } });
  }

  store(tx: Prisma.TransactionClient) {
    return {
      lockBrand: async (id: string): Promise<Brand | null> => {
        await tx.$executeRaw`UPDATE "CatalogBrand" SET "version" = "version" WHERE "id" = ${id}`;
        return tx.catalogBrand.findUnique({ where: { id } });
      },
      isBrandInUse: async (id: string): Promise<boolean> =>
        (await tx.catalogBrand.count({
          where: { id, products: { some: {} } },
        })) > 0,
      insertBrand: async (brand: Brand): Promise<Brand> =>
        tx.catalogBrand.create({ data: brand }),
      updateBrand: async (
        brand: Brand,
        expectedVersion: number,
      ): Promise<Brand> => {
        const { count } = await tx.catalogBrand.updateMany({
          where: { id: brand.id, version: expectedVersion },
          data: {
            name: brand.name,
            slug: brand.slug,
            version: { increment: 1 },
          },
        });
        if (count !== 1) throw new CatalogVersionConflictError();
        return tx.catalogBrand.findUniqueOrThrow({ where: { id: brand.id } });
      },
      deleteBrand: async (
        id: string,
        expectedVersion: number,
      ): Promise<void> => {
        const { count } = await tx.catalogBrand
          .deleteMany({ where: { id, version: expectedVersion } })
          .catch(rejectReferenced);
        if (count !== 1) throw new CatalogVersionConflictError();
      },
    };
  }
}
