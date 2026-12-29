import { describe, expect, it, vi } from 'vitest';
import { fakeCatalogStore } from '../../../../../test/support/fake-catalog-store.js';
import { CatalogTaxonomyService } from './catalog-taxonomy.service.js';

const now = new Date('2026-12-26T00:00:00.000Z');
const CONTEXT = {
  actor: { userId: 'admin', role: 'ADMIN' as const },
  action: 'TEST',
};

function setup() {
  const brand = {
    id: 'brand',
    name: 'Maker',
    slug: 'maker',
    version: 2,
    createdAt: now,
  };
  const store = fakeCatalogStore({ brand });
  const service = new CatalogTaxonomyService(
    { run: store.run, listBrands: vi.fn(), findBrandById: vi.fn() },
    { now: () => now },
    { next: () => 'generated-id' },
  );
  return { brand, store, service };
}

describe('CatalogTaxonomyService', () => {
  it('records the brand before and after a change', async () => {
    const { service, store, brand } = setup();
    const saved = await service.updateBrand(
      'brand',
      { version: 2, name: ' New ' },
      CONTEXT,
    );
    expect(saved).toEqual({ ...brand, name: 'New', version: 3 });
    expect(store.recordChange).toHaveBeenCalledExactlyOnceWith(
      CONTEXT,
      'BRAND',
      'brand',
      brand,
      saved,
    );
  });

  it('keeps a brand that products still use', async () => {
    const { service, store } = setup();
    store.isBrandInUse.mockResolvedValue(true);
    await expect(
      service.deleteBrand('brand', { version: 2 }, CONTEXT),
    ).rejects.toMatchObject({ code: 'CATALOG_CONFLICT' });
    expect(store.deleteBrand).not.toHaveBeenCalled();
  });

  it('refuses a stale version, a missing brand and an inactive account', async () => {
    const { service, store } = setup();
    await expect(
      service.deleteBrand('brand', { version: 1 }, CONTEXT),
    ).rejects.toMatchObject({ code: 'CATALOG_VERSION_CONFLICT' });
    store.access.isActiveAccount.mockResolvedValue(false);
    await expect(
      service.deleteBrand('brand', { version: 2 }, CONTEXT),
    ).rejects.toMatchObject({ code: 'CATALOG_NOT_FOUND' });
    await expect(
      service.createBrand({ name: 'Other', slug: 'other' }, CONTEXT),
    ).rejects.toMatchObject({ code: 'CATALOG_NOT_FOUND' });
    store.lockBrand.mockResolvedValue(null);
    await expect(
      service.updateBrand('brand', { version: 2, name: 'X' }, CONTEXT),
    ).rejects.toMatchObject({ code: 'CATALOG_NOT_FOUND' });
    expect(store.deleteBrand).not.toHaveBeenCalled();
    expect(store.insertBrand).not.toHaveBeenCalled();
    expect(store.updateBrand).not.toHaveBeenCalled();
  });
});
