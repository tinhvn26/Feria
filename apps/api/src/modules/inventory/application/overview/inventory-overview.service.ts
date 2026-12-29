import type { ShopActor } from '../../../shops/contracts/shops.api.js';
import {
  InventoryAccessDeniedError,
  InventoryValidationError,
} from '../../domain/errors/inventory.errors.js';
import { MAX_STOCK_QUANTITY } from '../../domain/policies/inventory-input.policy.js';
import type {
  InventoryOverviewFilter,
  InventoryOverviewReader,
  InventoryOverviewRow,
} from '../ports/inventory-overview.reader.js';
import { normalizePaging, toPage } from '../shared/inventory.results.js';
import type { InventoryPage } from '../shared/inventory.results.js';

export class InventoryOverviewService {
  constructor(private readonly reader: InventoryOverviewReader) {}

  async overview(
    query: InventoryOverviewFilter,
    actor: ShopActor,
  ): Promise<InventoryPage<InventoryOverviewRow>> {
    if (actor.role !== 'ADMIN') throw new InventoryAccessDeniedError();
    const { page, limit } = normalizePaging(query.page, query.limit);
    const { maxAvailable } = query;
    if (
      maxAvailable !== undefined &&
      (!Number.isSafeInteger(maxAvailable) ||
        maxAvailable < 0 ||
        maxAvailable > MAX_STOCK_QUANTITY)
    )
      throw new InventoryValidationError('Ngưỡng tồn kho không hợp lệ');
    const result = await this.reader.overview({ ...query, page, limit });
    return toPage(result, page, limit);
  }
}
