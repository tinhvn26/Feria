import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../platform/database/prisma.service.js';
import type { Category } from '../../domain/entities/category.js';
import { CatalogVersionConflictError } from '../../domain/errors/catalog.errors.js';
import type { Prisma } from '../../../../platform/database/generated/client.js';
import { catalogJson } from '../integrations/catalog-integrity.js';
import {
  persistedAttributes,
  byVietnameseName,
  rejectReferenced,
  toCategory,
} from './catalog-persistence.shared.js';

@Injectable()
export class PrismaCategoryRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listCategories(): Promise<Category[]> {
    return byVietnameseName(
      (
        await this.prisma.catalogCategory.findMany({
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
        })
      ).map((row) => toCategory(row)),
    );
  }
  async findCategoryById(id: string): Promise<Category | null> {
    const row = await this.prisma.catalogCategory.findUnique({ where: { id } });
    return row ? toCategory(row) : null;
  }
  store(tx: Prisma.TransactionClient) {
    const findCategory = async (id: string): Promise<Category | null> => {
      const row = await tx.catalogCategory.findUnique({ where: { id } });
      return row && toCategory(row);
    };
    return {
      findCategory,
      lockCategory: async (id: string): Promise<Category | null> => {
        await tx.$executeRaw`UPDATE "CatalogCategory" SET "version" = "version" WHERE "id" = ${id}`;
        return findCategory(id);
      },
      isCategoryInUse: async (id: string): Promise<boolean> =>
        (await tx.catalogCategory.count({
          where: {
            id,
            OR: [{ products: { some: {} } }, { children: { some: {} } }],
          },
        })) > 0,
      listCategoryVariants: async (categoryId: string) => {
        const rows = await tx.catalogVariant.findMany({
          where: { product: { categoryId } },
          select: { attributes: true },
        });
        return rows.map((row) => ({
          attributes: persistedAttributes(row.attributes),
        }));
      },
      insertCategory: async (category: Category): Promise<Category> =>
        toCategory(
          await tx.catalogCategory.create({
            data: {
              ...category,
              parentId: category.parentId ?? null,
              attributeDefinitions: catalogJson(
                category.attributeDefinitions ?? [],
              ),
            },
          }),
        ),
      updateCategory: async (
        category: Category,
        expectedVersion: number,
      ): Promise<Category> => {
        const { count } = await tx.catalogCategory.updateMany({
          where: { id: category.id, version: expectedVersion },
          data: {
            name: category.name,
            slug: category.slug,
            parentId: category.parentId ?? null,
            attributeDefinitions: catalogJson(
              category.attributeDefinitions ?? [],
            ),
            version: { increment: 1 },
          },
        });
        if (count !== 1) throw new CatalogVersionConflictError();
        return toCategory(
          await tx.catalogCategory.findUniqueOrThrow({
            where: { id: category.id },
          }),
        );
      },
      deleteCategory: async (
        id: string,
        expectedVersion: number,
      ): Promise<void> => {
        const { count } = await tx.catalogCategory
          .deleteMany({ where: { id, version: expectedVersion } })
          .catch(rejectReferenced);
        if (count !== 1) throw new CatalogVersionConflictError();
      },
    };
  }
}
