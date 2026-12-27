import type { ReservationResult } from '../../contracts/inventory.types.js';
import {
  confirmReservation,
  releaseReservation,
  shipReservationWarehouse,
} from '../../domain/entities/reservation.js';
import type {
  Reservation,
  ReservationLine,
} from '../../domain/entities/reservation.js';
import { releaseStock, shipStock } from '../../domain/entities/stock.js';
import { stockMovement } from '../../domain/entities/stock-movement.js';
import type { StockMovementType } from '../../domain/entities/stock-movement.js';
import {
  InventoryNotFoundError,
  ReservationStateError,
} from '../../domain/errors/inventory.errors.js';
import { inventoryId } from '../../domain/policies/inventory-input.policy.js';
import type { InventoryRepositories } from '../ports/inventory-unit-of-work.js';

export async function getReservationIn(
  tx: InventoryRepositories,
  reservationId: string,
): Promise<ReservationResult> {
  return toReservationResult(await load(tx, reservationId));
}

export async function confirmReservationIn(
  tx: InventoryRepositories,
  reservationId: string,
  now: Date,
): Promise<ReservationResult> {
  const current = await load(tx, reservationId);
  const next = confirmReservation(current, now);
  if (next === current) return toReservationResult(current);
  return toReservationResult(await tx.reservations.save(next, current.version));
}

export async function releaseReservationIn(
  tx: InventoryRepositories,
  reservationId: string,
  options: { refuseIfShipped?: boolean },
  now: Date,
): Promise<ReservationResult> {
  const current = await load(tx, reservationId);
  if (
    options.refuseIfShipped &&
    current.lines.some((line) => line.shippedAt !== null)
  )
    throw new ReservationStateError('Một phần hàng giữ đã được giao');
  const { reservation, released } = releaseReservation(current, now);
  if (reservation === current) return toReservationResult(current);
  await giveBackStock(
    tx,
    released,
    'RELEASE',
    current.id,
    'Lượt giữ hàng đã được huỷ',
    now,
  );
  return toReservationResult(
    await tx.reservations.save(reservation, current.version),
  );
}

export async function shipReservationIn(
  tx: InventoryRepositories,
  reservationId: string,
  warehouseId: string,
  now: Date,
): Promise<ReservationResult> {
  const warehouse = inventoryId(warehouseId, 'mã kho');
  const current = await load(tx, reservationId);
  const { reservation, shipped } = shipReservationWarehouse(
    current,
    warehouse,
    now,
  );
  const stocks = await loadStocks(tx, shipped);
  await tx.stocks.saveAll(
    shipped.map(({ stockId, quantity }) =>
      shipStock(stocks.get(stockId)!, quantity, now),
    ),
  );
  await tx.stocks.appendMovements(
    shipped.map(({ stockId, quantity }) =>
      stockMovement({
        stockId,
        type: 'SHIP',
        onHandDelta: -quantity,
        reservedDelta: -quantity,
        reason: `Shipped for ${current.reference}`,
        reservationId: current.id,
        createdAt: now,
      }),
    ),
  );
  return toReservationResult(
    await tx.reservations.save(reservation, current.version),
  );
}

export async function giveBackStock(
  tx: InventoryRepositories,
  lines: readonly ReservationLine[],
  type: Extract<StockMovementType, 'RELEASE' | 'EXPIRE'>,
  reservationId: string,
  reason: string,
  now: Date,
): Promise<void> {
  const stocks = await loadStocks(tx, lines);
  await tx.stocks.saveAll(
    lines.map(({ stockId, quantity }) =>
      releaseStock(stocks.get(stockId)!, quantity, now),
    ),
  );
  await tx.stocks.appendMovements(
    lines.map(({ stockId, quantity }) =>
      stockMovement({
        stockId,
        type,
        onHandDelta: 0,
        reservedDelta: -quantity,
        reason,
        reservationId,
        createdAt: now,
      }),
    ),
  );
}

export function toReservationResult(
  reservation: Reservation,
): ReservationResult {
  return {
    reservationId: reservation.id,
    reference: reservation.reference,
    status: reservation.status,
    expiresAt: reservation.expiresAt,
    allocations: reservation.lines.map((line) => ({
      variantId: line.variantId,
      warehouseId: line.warehouseId,
      quantity: line.quantity,
      shipped: line.shippedAt !== null,
    })),
  };
}

async function load(tx: InventoryRepositories, reservationId: string): Promise<Reservation> {
  const reservation = await tx.reservations.findById(
    inventoryId(reservationId, 'mã lượt giữ hàng'),
  );
  if (!reservation)
    throw new InventoryNotFoundError('Không tìm thấy lượt giữ hàng');
  return reservation;
}

async function loadStocks(tx: InventoryRepositories, lines: readonly ReservationLine[]) {
  const stocks = await tx.stocks.findByIds(lines.map((line) => line.stockId));
  return new Map(stocks.map((stock) => [stock.id, stock]));
}
