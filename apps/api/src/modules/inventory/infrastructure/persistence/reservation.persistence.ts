import type { Prisma } from '../../../../platform/database/generated/client.js';
import {
  confirmReservationIn,
  getReservationIn,
  releaseReservationIn,
  shipReservationIn,
  takeBackReservationIn,
} from '../../application/reservations/reservation-transitions.js';
import type { TransactionReservations } from '../../contracts/inventory.api.js';
import { inventoryRepositories } from './prisma-inventory-unit-of-work.js';

export function reservationsInTransaction(
  tx: Prisma.TransactionClient,
): TransactionReservations {
  const db = inventoryRepositories(tx);
  return {
    get: (id) => getReservationIn(db, id),
    confirm: (id) => confirmReservationIn(db, id, new Date()),
    release: (id, options = {}) =>
      releaseReservationIn(db, id, options, new Date()),
    ship: (id, warehouseId) => shipReservationIn(db, id, warehouseId, new Date()),
    takeBack: (id) => takeBackReservationIn(db, id, new Date()),
  };
}
