import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../platform/database/generated/client.js';
import { PrismaService } from '../../../../platform/database/prisma.service.js';
import type { CatalogStore } from '../../application/ports/catalog-store.js';
import type {
  AdminProductListQuery,
  CatalogBrowseQuery,
  CatalogRepository,
  ProductListQuery,
} from '../../application/ports/catalog.repository.js';
import {
  auditCatalog,
  catalogAccess,
} from '../integrations/catalog-integrity.js';
import { catalogWrite } from './catalog-persistence.shared.js';
import { PrismaBrandRepository } from './prisma-brand.repository.js';
import { PrismaCategoryRepository } from './prisma-category.repository.js';
import { PrismaProductRepository } from './prisma-product.repository.js';

@Injectable()
export class PrismaCatalogRepository implements CatalogRepository {
  private readonly categories: PrismaCategoryRepository;
  private readonly brands: PrismaBrandRepository;
  private readonly products: PrismaProductRepository;

  constructor(private readonly prisma: PrismaService) {
    this.categories = new PrismaCategoryRepository(prisma);
    this.brands = new PrismaBrandRepository(prisma);
    this.products = new PrismaProductRepository(prisma);
  }

  runInTransaction<T>(
    work: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return catalogWrite(() => this.prisma.$transaction(work));
  }
  run<T>(work: (store: CatalogStore) => Promise<T>): Promise<T> {
    return this.runInTransaction((tx) => work(this.store(tx)));
  }
  store(tx: Prisma.TransactionClient): CatalogStore {
    return {
      access: catalogAccess(tx),
      recordChange: (context, type, id, before, after, shopId) =>
        auditCatalog(tx, context, type, id, before, after, shopId),
      ...this.categories.store(tx),
      ...this.brands.store(tx),
      ...this.products.store(tx),
    };
  }

  listCategories() {
    return this.categories.listCategories();
  }
  findCategoryById(id: string) {
    return this.categories.findCategoryById(id);
  }

  listBrands() {
    return this.brands.listBrands();
  }
  findBrandById(id: string) {
    return this.brands.findBrandById(id);
  }

  findProductById(id: string) {
    return this.products.findProductById(id);
  }
  findPublishedProductBySlug(slug: string) {
    return this.products.findPublishedProductBySlug(slug);
  }
  listPublishedProducts(query: ProductListQuery) {
    return this.products.listPublishedProducts(query);
  }
  browsePublishedProducts(query: CatalogBrowseQuery) {
    return this.products.browsePublishedProducts(query);
  }
  listAdminProducts(query: AdminProductListQuery) {
    return this.products.listAdminProducts(query);
  }
}
