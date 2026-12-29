import { vi } from 'vitest';
import type { CatalogStore } from '../../src/modules/catalog/application/ports/catalog-store.js';
import type { Brand } from '../../src/modules/catalog/domain/entities/brand.js';
import type { Category } from '../../src/modules/catalog/domain/entities/category.js';
import type { ProductSnapshot } from '../../src/modules/catalog/domain/entities/product.js';

const saved = async <T extends { version: number }>(
  value: T,
  version: number,
): Promise<T> => ({ ...value, version: version + 1 });

/** A store holding the given rows, open to every caller. `run` works on it directly. */
export function fakeCatalogStore(
  rows: {
    categories?: Category[];
    brand?: Brand;
    product?: ProductSnapshot;
  } = {},
) {
  const category = async (id: string) =>
    rows.categories?.find((row) => row.id === id) ?? null;
  const store = {
    access: {
      isActiveAccount: vi
        .fn<CatalogStore['access']['isActiveAccount']>()
        .mockResolvedValue(true),
      findShopState: vi
        .fn<CatalogStore['access']['findShopState']>()
        .mockResolvedValue({ ownerId: 'seller', sellable: true }),
    },
    recordChange: vi
      .fn<CatalogStore['recordChange']>()
      .mockResolvedValue(undefined),
    findCategory: vi.fn<CatalogStore['findCategory']>(category),
    lockCategory: vi.fn<CatalogStore['lockCategory']>(category),
    isCategoryInUse: vi
      .fn<CatalogStore['isCategoryInUse']>()
      .mockResolvedValue(false),
    listCategoryVariants: vi
      .fn<CatalogStore['listCategoryVariants']>()
      .mockResolvedValue([]),
    insertCategory: vi.fn<CatalogStore['insertCategory']>(async (row) => row),
    updateCategory: vi.fn<CatalogStore['updateCategory']>(saved),
    deleteCategory: vi
      .fn<CatalogStore['deleteCategory']>()
      .mockResolvedValue(undefined),
    lockBrand: vi
      .fn<CatalogStore['lockBrand']>()
      .mockResolvedValue(rows.brand ?? null),
    isBrandInUse: vi
      .fn<CatalogStore['isBrandInUse']>()
      .mockResolvedValue(false),
    insertBrand: vi.fn<CatalogStore['insertBrand']>(async (row) => row),
    updateBrand: vi.fn<CatalogStore['updateBrand']>(saved),
    deleteBrand: vi
      .fn<CatalogStore['deleteBrand']>()
      .mockResolvedValue(undefined),
    lockProduct: vi
      .fn<CatalogStore['lockProduct']>()
      .mockResolvedValue(rows.product ?? null),
    hasPendingRevision: vi
      .fn<CatalogStore['hasPendingRevision']>()
      .mockResolvedValue(false),
    insertProduct: vi.fn<CatalogStore['insertProduct']>(async (row) => row),
    updateProduct: vi.fn<CatalogStore['updateProduct']>(saved),
    voidOpenRevisions: vi
      .fn<CatalogStore['voidOpenRevisions']>()
      .mockResolvedValue(undefined),
  } satisfies CatalogStore;
  return {
    ...store,
    run: <T>(work: (tx: CatalogStore) => Promise<T>) => work(store),
  };
}
