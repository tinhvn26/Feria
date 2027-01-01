import type {
  ReservationResult,
  ReserveStockRequest,
} from './inventory.types.js';

export const INVENTORY_RESERVATIONS = Symbol('INVENTORY_RESERVATIONS');

export interface InventoryReservations {
  reserve(request: ReserveStockRequest): Promise<ReservationResult>;
  get(reservationId: string): Promise<ReservationResult>;
  confirm(reservationId: string): Promise<ReservationResult>;
  release(reservationId: string, options?: { refuseIfShipped?: boolean }): Promise<ReservationResult>;
  ship(reservationId: string, warehouseId: string): Promise<ReservationResult>;
  takeBack(reservationId: string): Promise<ReservationResult>;
  expireDue(limit?: number): Promise<number>;
}

export type TransactionReservations = Pick<
  InventoryReservations,
  'get' | 'confirm' | 'release' | 'ship' | 'takeBack'
>;

export type {
  ReservationAllocation,
  ReservationResult,
  ReserveStockRequest,
} from './inventory.types.js';
export {
  IdempotencyConflictError,
  InsufficientStockError,
  InventoryAccessDeniedError,
  InventoryConflictError,
  InventoryNotFoundError,
  InventoryValidationError,
  ReservationStateError,
} from '../domain/errors/inventory.errors.js';
