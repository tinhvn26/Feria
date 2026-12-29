import { CatalogAdminService } from '../../src/modules/catalog/application/admin/catalog-admin.service.js';
import type { CatalogMutationContext } from '../../src/modules/catalog/application/ports/catalog-actor.js';
import {
  createProduct,
  saveProduct,
} from '../../src/modules/catalog/application/shared/product-writes.js';
import { CatalogTaxonomyService } from '../../src/modules/catalog/application/taxonomy/catalog-taxonomy.service.js';
import type { Brand } from '../../src/modules/catalog/domain/entities/brand.js';
import type { Category } from '../../src/modules/catalog/domain/entities/category.js';
import type { ProductSnapshot } from '../../src/modules/catalog/domain/entities/product.js';
import { PrismaCatalogRepository } from '../../src/modules/catalog/infrastructure/persistence/prisma-catalog.repository.js';
import type { PrismaService } from '../../src/platform/database/prisma.service.js';

export type CatalogWriter = ReturnType<typeof catalogWriter>;

/** The real repository, plus whole-record writes that go through the application rules. */
export function catalogWriter(prisma: PrismaService) {
  const repository = new PrismaCatalogRepository(prisma);
  const admin = (id = 'unused', now = new Date()) =>
    new CatalogAdminService(repository, { next: () => id }, { now: () => now });
  const taxonomy = (id = 'unused', now = new Date()) =>
    new CatalogTaxonomyService(
      repository,
      { now: () => now },
      { next: () => id },
    );
  return Object.assign(repository, {
    createCategory: (category: Category, context: CatalogMutationContext) =>
      admin(category.id, category.createdAt).createCategory(category, context),
    saveCategory: (
      { id, name, slug, parentId, attributeDefinitions }: Category,
      version: number,
      context: CatalogMutationContext,
    ) =>
      admin().updateCategory(
        id,
        { version, name, slug, parentId, attributeDefinitions },
        context,
      ),
    deleteCategory: (
      id: string,
      version: number,
      context: CatalogMutationContext,
    ) => admin().deleteCategory(id, { version }, context),
    createBrand: (brand: Brand, context: CatalogMutationContext) =>
      taxonomy(brand.id, brand.createdAt).createBrand(brand, context),
    saveBrand: (
      { id, name, slug }: Brand,
      version: number,
      context: CatalogMutationContext,
    ) => taxonomy().updateBrand(id, { version, name, slug }, context),
    deleteBrand: (
      id: string,
      version: number,
      context: CatalogMutationContext,
    ) => taxonomy().deleteBrand(id, { version }, context),
    createProduct: (
      product: ProductSnapshot,
      context: CatalogMutationContext,
    ) => repository.run((store) => createProduct(store, product, context)),
    saveProduct: (
      product: ProductSnapshot,
      version: number,
      context: CatalogMutationContext,
    ) =>
      repository.run((store) => saveProduct(store, product, version, context)),
  });
}
