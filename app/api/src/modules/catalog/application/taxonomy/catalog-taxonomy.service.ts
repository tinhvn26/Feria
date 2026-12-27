import { createBrand, updateBrand } from '../../domain/entities/brand.js';
import type { Brand } from '../../domain/entities/brand.js';
import {
  CatalogConflictError,
  CatalogNotFoundError,
  CatalogVersionConflictError,
} from '../../domain/errors/catalog.errors.js';
import { catalogId } from '../../domain/policies/catalog-input.policy.js';
import { requireCatalogWrite } from '../shared/catalog-access.js';
import { assertProductVersion } from '../shared/catalog-query.policy.js';
import type { BrandStore } from '../ports/catalog-store.js';
import type { CatalogTaxonomyRepository } from '../ports/catalog-taxonomy.repository.js';
import type {
  CatalogClock,
  CatalogIdGenerator,
} from '../ports/catalog-runtime.js';
import type { CatalogMutationContext } from '../ports/catalog-actor.js';

export class CatalogTaxonomyService {
  constructor(
    private readonly brands: CatalogTaxonomyRepository,
    private readonly clock: CatalogClock,
    private readonly ids: CatalogIdGenerator,
  ) {}

  listBrands() {
    return this.brands.listBrands();
  }

  async getBrand(id: string) {
    const brand = await this.brands.findBrandById(catalogId(id));
    if (!brand) throw new CatalogNotFoundError('Không tìm thấy thương hiệu');
    return brand;
  }

  createBrand(
    input: { name: string; slug: string },
    context: CatalogMutationContext,
  ) {
    const brand = createBrand({
      ...input,
      id: this.ids.next(),
      now: this.clock.now(),
    });
    return this.brands.run(async (store) => {
      await requireCatalogWrite(store.access, context, null);
      const created = await store.insertBrand(brand);
      await store.recordChange(context, 'BRAND', created.id, null, created);
      return created;
    });
  }

  async updateBrand(
    id: string,
    input: { version: number; name?: string; slug?: string },
    context: CatalogMutationContext,
  ) {
    assertProductVersion(input.version);
    const brandId = catalogId(id);
    return this.brands.run(async (store) => {
      const brand = await this.claim(store, brandId, input.version, context);
      const saved = await store.updateBrand(
        updateBrand(brand, input),
        input.version,
      );
      await store.recordChange(context, 'BRAND', brandId, brand, saved);
      return saved;
    });
  }

  async deleteBrand(
    id: string,
    input: { version: number },
    context: CatalogMutationContext,
  ) {
    assertProductVersion(input.version);
    const brandId = catalogId(id);
    await this.brands.run(async (store) => {
      const brand = await this.claim(store, brandId, input.version, context);
      if (await store.isBrandInUse(brandId))
        throw new CatalogConflictError('Thương hiệu vẫn đang được sử dụng');
      await store.deleteBrand(brandId, input.version);
      await store.recordChange(context, 'BRAND', brandId, brand, null);
    });
  }

  private async claim(
    store: BrandStore,
    id: string,
    expectedVersion: number,
    context: CatalogMutationContext,
  ): Promise<Brand> {
    const brand = await store.lockBrand(id);
    if (!brand) throw new CatalogNotFoundError('Không tìm thấy thương hiệu');
    await requireCatalogWrite(store.access, context, null);
    if (brand.version !== expectedVersion)
      throw new CatalogVersionConflictError();
    return brand;
  }
}
