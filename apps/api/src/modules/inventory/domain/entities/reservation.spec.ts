import { describe, expect, it } from 'vitest';
import { ReservationStateError } from '../errors/inventory.errors.js';
import { Reservation } from './reservation.js';

const now = new Date('2026-11-22T00:00:00.000Z');
const later = new Date('2026-11-22T00:20:00.000Z');
const active = Reservation.create({
  id: 'r1',
  idempotencyKey: 'order-1',
  requestHash: 'hash',
  reference: 'order-1',
  expiresAt: new Date('2026-11-22T00:15:00.000Z'),
  lines: [
    {
      stockId: 'a',
      warehouseId: 'wa',
      variantId: 'v1',
      quantity: 2,
      shippedAt: null,
    },
    {
      stockId: 'b',
      warehouseId: 'wb',
      variantId: 'v1',
      quantity: 1,
      shippedAt: null,
    },
  ],
  now,
});

describe('Reservation', () => {
  it('ships per warehouse and becomes SHIPPED when every warehouse shipped', () => {
    const allocated = active.confirm(now);
    expect(allocated).toMatchObject({ status: 'ALLOCATED', expiresAt: null });
    const first = allocated.shipWarehouse('wa', now);
    expect(first.shipped.map((line) => line.stockId)).toEqual(['a']);
    expect(first.reservation.status).toBe('ALLOCATED');
    expect(() => first.reservation.shipWarehouse('wa', now)).toThrow(
      ReservationStateError,
    );
    expect(first.reservation.shipWarehouse('wb', now).reservation.status).toBe(
      'SHIPPED',
    );
  });

  it('releases only the unshipped part and is idempotent', () => {
    const partly = active.confirm(now).shipWarehouse('wa', now).reservation;
    const { reservation, released } = partly.release(now);
    expect(released.map((line) => line.stockId)).toEqual(['b']);
    expect(reservation.heldLines).toEqual([]);
    expect(reservation.release(now).released).toEqual([]);
  });

  it('expires only active reservations past their TTL', () => {
    expect(() => active.expire(now)).toThrow(ReservationStateError);
    const expired = active.expire(later);
    expect(expired.reservation.status).toBe('EXPIRED');
    expect(expired.released).toHaveLength(2);
    expect(() => active.confirm(later)).toThrow(ReservationStateError);
    expect(() => expired.reservation.confirm(later)).toThrow(
      ReservationStateError,
    );
  });

  it('cannot ship before confirmation or release after shipping', () => {
    expect(() => active.shipWarehouse('wa', now)).toThrow(
      ReservationStateError,
    );
    let shipped = active.confirm(now);
    shipped = shipped.shipWarehouse('wa', now).reservation;
    shipped = shipped.shipWarehouse('wb', now).reservation;
    expect(() => shipped.release(now)).toThrow(ReservationStateError);
  });

  it('takes everything back once, and only after every warehouse shipped', () => {
    const partly = active.confirm(now).shipWarehouse('wa', now).reservation;
    expect(() => active.takeBack(now)).toThrow(ReservationStateError);
    expect(() => partly.takeBack(now)).toThrow(ReservationStateError);
    const shipped = partly.shipWarehouse('wb', now).reservation;
    const { reservation, returned } = shipped.takeBack(now);
    expect(reservation.status).toBe('RETURNED');
    expect(returned.map((line) => line.stockId)).toEqual(['a', 'b']);
    expect(reservation.takeBack(now)).toEqual({ reservation, returned: [] });
    expect(() => reservation.release(now)).toThrow(ReservationStateError);
  });

  it('changes only through its methods, and leaves the previous reservation as it was', () => {
    const allocated = active.confirm(now);
    allocated.shipWarehouse('wa', now);
    allocated.toSnapshot().lines[0].quantity = 99;
    expect(allocated.lines[0]).toMatchObject({ quantity: 2, shippedAt: null });
    expect(active.status).toBe('ACTIVE');
    // @ts-expect-error A copy with another status is not a Reservation.
    const forged: Reservation = { ...active.toSnapshot(), status: 'SHIPPED' };
    expect(forged).not.toBeInstanceOf(Reservation);
  });
});
