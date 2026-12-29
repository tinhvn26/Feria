import { describe, expect, it, vi } from 'vitest';
import { InventoryOverviewService } from '../src/modules/inventory/application/overview/inventory-overview.service.js';
import type {
  InventoryOverviewReader,
  InventoryOverviewRow,
} from '../src/modules/inventory/application/ports/inventory-overview.reader.js';
import {
  InventoryAccessDeniedError,
  InventoryValidationError,
} from '../src/modules/inventory/domain/errors/inventory.errors.js';

const admin = { userId: 'a1', role: 'ADMIN' as const };
const seller = { userId: 'u1', role: 'EMPLOYER' as const };
const row: InventoryOverviewRow = {
  variantId: 'v1',
  sku: 'SKU-1',
  variantName: 'Trắng / M',
  productId: 'p1',
  productName: 'Áo',
  productSlug: 'ao',
  shopId: 's1',
  shopName: 'An',
  shopStatus: 'ACTIVE',
  onHand: 0,
  reserved: 0,
  available: 0,
};

function setup() {
  const overview = vi.fn<InventoryOverviewReader['overview']>(async () => ({
    items: [row],
    total: 25,
  }));
  return { overview, service: new InventoryOverviewService({ overview }) };
}

describe('InventoryOverviewService', () => {
  it('rejects non-admins without reading', async () => {
    const { overview, service } = setup();
    await expect(
      service.overview({ page: 1, limit: 20 }, seller),
    ).rejects.toBeInstanceOf(InventoryAccessDeniedError);
    expect(overview).not.toHaveBeenCalled();
  });

  it('passes filters through for admins, keeping a zero threshold', async () => {
    const { overview, service } = setup();
    const query = { shopId: 's1', maxAvailable: 0, page: 2, limit: 10 };
    await expect(service.overview(query, admin)).resolves.toEqual({
      items: [row],
      total: 25,
      page: 2,
      limit: 10,
      pages: 3,
    });
    expect(overview).toHaveBeenCalledWith(query);
  });

  it('rejects bad paging', async () => {
    const { service } = setup();
    await expect(
      service.overview({ page: 1, limit: 101 }, admin),
    ).rejects.toBeInstanceOf(InventoryValidationError);
  });

  it.each([-1, 1.5, 1_000_000_001])(
    'rejects maxAvailable %s',
    async (maxAvailable) => {
      const { service } = setup();
      await expect(
        service.overview({ maxAvailable, page: 1, limit: 20 }, admin),
      ).rejects.toBeInstanceOf(InventoryValidationError);
    },
  );
});
