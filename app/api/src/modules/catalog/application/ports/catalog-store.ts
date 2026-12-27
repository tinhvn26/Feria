import type { Brand } from '../../domain/entities/brand.js';
import type { Category } from '../../domain/entities/category.js';
import type { ProductSnapshot } from '../../domain/entities/product.js';
import type { CatalogAccessReader } from './catalog-access.reader.js';
import type { CatalogMutationContext } from './catalog-actor.js';

export interface CatalogChangeStore {
  access: CatalogAccessReader;
  recordChange(
    context: CatalogMutationContext,
    entityType: 'CATEGORY' | 'BRAND' | 'PRODUCT',
    entityId: string,
    before: unknown,
    after: unknown,
    shopId?: string | null,
  ): Promise<void>;
}

export interface CategoryStore extends CatalogChangeStore {
  findCategory(id: string): Promise<Category | null>;
  lockCategory(id: string): Promise<Category | null>;
  isCategoryInUse(id: string): Promise<boolean>;
  listCategoryVariants(categoryId: string): Promise<Array<{ attributes: Record<string, string> }>>;
  insertCategory(category: Category): Promise<Category>;
  updateCategory(category: Category, expectedVersion: number): Promise<Category>;
  deleteCategory(id: string, expectedVersion: number): Promise<void>;
}

export interface BrandStore extends CatalogChangeStore {
  lockBrand(id: string): Promise<Brand | null>;
  isBrandInUse(id: string): Promise<boolean>;
  insertBrand(brand: Brand): Promise<Brand>;
  updateBrand(brand: Brand, expectedVersion: number): Promise<Brand>;
  deleteBrand(id: string, expectedVersion: number): Promise<void>;
}

export interface ProductStore extends CatalogChangeStore, Pick<CategoryStore, 'findCategory' | 'lockCategory'> {
  lockProduct(id: string): Promise<ProductSnapshot | null>;
  hasPendingRevision(productId: string): Promise<boolean>;
  insertProduct(product: ProductSnapshot): Promise<ProductSnapshot>;
  updateProduct(product: ProductSnapshot, expectedVersion: number): Promise<ProductSnapshot>;
  voidOpenRevisions(productId: string, note: string): Promise<void>;
}

export type CatalogStore = CategoryStore & BrandStore & ProductStore;

export interface CatalogTransactions<Store> {
  run<T>(work: (store: Store) => Promise<T>): Promise<T>;
}
