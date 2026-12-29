import type { Brand } from '../../domain/entities/brand.js';
import type { BrandStore, CatalogTransactions } from './catalog-store.js';

export interface CatalogTaxonomyRepository extends CatalogTransactions<BrandStore> {
  listBrands(): Promise<Brand[]>;

  findBrandById(id: string): Promise<Brand | null>;
}
