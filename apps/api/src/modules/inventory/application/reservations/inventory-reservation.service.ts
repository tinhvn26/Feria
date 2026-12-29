import { createHash } from 'node:crypto';
import type { CatalogPricing } from '../../../catalog/contracts/catalog-pricing.api.js';
import type { InventoryReservations } from '../../contracts/inventory.api.js';
import type {
  ReservationResult,
  ReserveStockRequest,
} from '../../contracts/inventory.types.js';
import {
  createReservation,
  expireReservation,
  isReservationExpired,
} from '../../domain/entities/reservation.js';
import type { Reservation } from '../../domain/entities/reservation.js';
import { reserveStock } from '../../domain/entities/stock.js';
import { stockMovement } from '../../domain/entities/stock-movement.js';
import {
  IdempotencyConflictError,
  InventoryConflictError,
  InventoryValidationError,
} from '../../domain/errors/inventory.errors.js';
import {
  inventoryId,
  positiveQuantity,
} from '../../domain/policies/inventory-input.policy.js';
import { allocateStock } from '../../domain/policies/stock-allocation.policy.js';
import type {
  InventoryClock,
  InventoryIdGenerator,
} from '../ports/inventory-runtime.js';
import type {
  InventoryRepositories,
  InventoryUnitOfWork,
} from '../ports/inventory-unit-of-work.js';
import { retryOnConflict } from '../shared/inventory-retry.js';
import {
  confirmReservationIn,
  getReservationIn,
  giveBackStock,
  releaseReservationIn,
  shipReservationIn,
  toReservationResult,
} from './reservation-transitions.js';

const MAX_LINES = 100;
const MAX_LINE_QUANTITY = 999;

export class InventoryReservationService implements InventoryReservations {
  constructor(
    private readonly unitOfWork: InventoryUnitOfWork,
    private readonly pricing: CatalogPricing,
    private readonly options: { ttlSeconds: number },
    private readonly ids: InventoryIdGenerator,
    private readonly clock: InventoryClock,
  ) {}

  async reserve(request: ReserveStockRequest): Promise<ReservationResult> {
    const input = this.validate(request);
    const requestHash = createHash('sha256')
      .update(
        JSON.stringify({ reference: input.reference, lines: input.lines }),
      )
      .digest('hex');

    const existing = await this.unitOfWork.read((tx) =>
      tx.reservations.findByIdempotencyKey(input.idempotencyKey),
    );
    if (existing) return this.replay(existing, requestHash);

    await this.pricing.quote({ lines: input.lines });

    return retryOnConflict(() =>
      this.unitOfWork.runInTurn(async (tx) => {
        const duplicate = await tx.reservations.findByIdempotencyKey(
          input.idempotencyKey,
        );
        if (duplicate) return this.replay(duplicate, requestHash);

        const now = this.clock.now();
        const candidates = await tx.stocks.findCandidates(
          input.lines.map((line) => line.variantId),
        );
        const allocations = allocateStock(input.lines, candidates);
        const stocks = new Map(
          candidates.map((candidate) => [candidate.stockId, candidate.stock]),
        );
        await tx.stocks.saveAll(
          allocations.map(({ stockId, quantity }) =>
            reserveStock(stocks.get(stockId)!, quantity, now),
          ),
        );
        const reservation = createReservation({
          id: this.ids.next(),
          idempotencyKey: input.idempotencyKey,
          requestHash,
          reference: input.reference,
          expiresAt: new Date(now.getTime() + this.options.ttlSeconds * 1000),
          lines: allocations.map((allocation) => ({
            ...allocation,
            shippedAt: null,
          })),
          now,
        });
        await tx.reservations.insert(reservation);
        await tx.stocks.appendMovements(
          allocations.map(({ stockId, quantity }) =>
            stockMovement({
              stockId,
              type: 'RESERVE',
              onHandDelta: 0,
              reservedDelta: quantity,
              reason: `Reserved for ${input.reference}`,
              reservationId: reservation.id,
              createdAt: now,
            }),
          ),
        );
        return toReservationResult(reservation);
      }),
    );
  }

  get(reservationId: string): Promise<ReservationResult> {
    return this.unitOfWork.read((tx) => getReservationIn(tx, reservationId));
  }

  confirm(reservationId: string): Promise<ReservationResult> {
    return this.change((tx, now) =>
      confirmReservationIn(tx, reservationId, now),
    );
  }

  release(
    reservationId: string,
    options: { refuseIfShipped?: boolean } = {},
  ): Promise<ReservationResult> {
    return this.change((tx, now) =>
      releaseReservationIn(tx, reservationId, options, now),
    );
  }

  ship(reservationId: string, warehouseId: string): Promise<ReservationResult> {
    return this.change((tx, now) =>
      shipReservationIn(tx, reservationId, warehouseId, now),
    );
  }

  async expireDue(limit = 100): Promise<number> {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 1000)
      throw new InventoryValidationError('Limit phải từ 1 đến 1000');
    const ids = await this.unitOfWork.read((tx) =>
      tx.reservations.findExpiredIds(this.clock.now(), limit),
    );
    let expired = 0;
    for (const id of ids) {
      try {
        const done = await retryOnConflict(() =>
          this.unitOfWork.run(async (tx) => {
            const current = await tx.reservations.findById(id);
            const now = this.clock.now();
        
            if (!current || !isReservationExpired(current, now)) return false;
            const { reservation, released } = expireReservation(current, now);
            await giveBackStock(
              tx,
              released,
              'EXPIRE',
              current.id,
              'Lượt giữ hàng đã hết hạn',
              now,
            );
            await tx.reservations.save(reservation, current.version);
            return true;
          }),
        );
        if (done) expired++;
      } catch (error) {
        if (!(error instanceof InventoryConflictError)) throw error;
      }
    }
    return expired;
  }

  private validate(request: ReserveStockRequest) {
    if (typeof request !== 'object' || request === null)
      throw new InventoryValidationError('Cần yêu cầu giữ hàng');
    const idempotencyKey = inventoryId(
      request.idempotencyKey,
      'khoá idempotency',
    );
    const reference = inventoryId(request.reference, 'mã tham chiếu');
    if (
      !Array.isArray(request.lines) ||
      request.lines.length < 1 ||
      request.lines.length > MAX_LINES
    )
      throw new InventoryValidationError(
        `Yêu cầu giữ hàng cần từ 1 đến ${MAX_LINES} biến thể không trùng nhau`,
      );
    const seen = new Set<string>();
    const lines = request.lines.map((line) => {
      const variantId = inventoryId(line?.variantId, 'mã biến thể');
      if (seen.has(variantId))
        throw new InventoryValidationError('Biến thể bị trùng trong yêu cầu giữ hàng');
      seen.add(variantId);
      return {
        variantId,
        quantity: positiveQuantity(line.quantity, MAX_LINE_QUANTITY),
      };
    });
    lines.sort((a, b) => a.variantId.localeCompare(b.variantId));
    return { idempotencyKey, reference, lines };
  }

  private replay(existing: Reservation, requestHash: string): ReservationResult {
    if (existing.requestHash !== requestHash)
      throw new IdempotencyConflictError();
    return toReservationResult(existing);
  }

  private change(
    work: (tx: InventoryRepositories, now: Date) => Promise<ReservationResult>,
  ): Promise<ReservationResult> {
    return retryOnConflict(() =>
      this.unitOfWork.run((tx) => work(tx, this.clock.now())),
    );
  }
}
