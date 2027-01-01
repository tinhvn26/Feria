import { ReservationStateError } from '../errors/inventory.errors.js';
import { inventoryDate } from '../policies/inventory-input.policy.js';

export type ReservationStatus =
  'ACTIVE' | 'ALLOCATED' | 'SHIPPED' | 'RETURNED' | 'RELEASED' | 'EXPIRED';

export interface ReservationLine {
  stockId: string;
  warehouseId: string;
  variantId: string;
  quantity: number;
  shippedAt: Date | null;
}

export interface ReservationSnapshot {
  id: string;
  idempotencyKey: string;
  requestHash: string;
  reference: string;
  status: ReservationStatus;
  expiresAt: Date | null;
  lines: ReservationLine[];
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

function copy(snapshot: ReservationSnapshot): ReservationSnapshot {
  return { ...snapshot, lines: snapshot.lines.map((line) => ({ ...line })) };
}

export class Reservation {
  private constructor(
    private readonly snapshot: Readonly<ReservationSnapshot>,
  ) {}

  static create(
    input: Omit<
      ReservationSnapshot,
      'status' | 'version' | 'createdAt' | 'updatedAt'
    > & { now: Date },
  ): Reservation {
    const { now, ...rest } = input;
    if (rest.lines.length === 0)
      throw new ReservationStateError(
        'Yêu cầu giữ hàng phải có ít nhất một dòng',
      );
    return Reservation.restore({
      ...rest,
      status: 'ACTIVE',
      version: 0,
      createdAt: inventoryDate(now),
      updatedAt: inventoryDate(now),
    });
  }

  static restore(snapshot: ReservationSnapshot): Reservation {
    return new Reservation(copy(snapshot));
  }

  toSnapshot(): ReservationSnapshot {
    return copy(this.snapshot);
  }

  get id() {
    return this.snapshot.id;
  }
  get requestHash() {
    return this.snapshot.requestHash;
  }
  get reference() {
    return this.snapshot.reference;
  }
  get status() {
    return this.snapshot.status;
  }
  get expiresAt() {
    return this.snapshot.expiresAt;
  }
  get lines(): readonly Readonly<ReservationLine>[] {
    return this.snapshot.lines;
  }
  get version() {
    return this.snapshot.version;
  }

  get heldLines(): readonly Readonly<ReservationLine>[] {
    return this.status === 'ACTIVE' || this.status === 'ALLOCATED'
      ? this.lines.filter((line) => line.shippedAt === null)
      : [];
  }

  isExpired(now: Date): boolean {
    return (
      this.status === 'ACTIVE' &&
      this.expiresAt !== null &&
      this.expiresAt.getTime() <= now.getTime()
    );
  }

  confirm(now: Date): Reservation {
    if (this.status === 'ALLOCATED') return this;
    if (this.status !== 'ACTIVE' || this.isExpired(now))
      throw new ReservationStateError(
        'Chỉ có thể xác nhận lượt giữ hàng đang hoạt động và chưa hết hạn',
      );
    return this.change({ status: 'ALLOCATED', expiresAt: null }, now);
  }

  shipWarehouse(
    warehouseId: string,
    now: Date,
  ): {
    reservation: Reservation;
    shipped: readonly Readonly<ReservationLine>[];
  } {
    if (this.status !== 'ALLOCATED')
      throw new ReservationStateError(
        'Chỉ có thể giao lượt giữ hàng đã phân bổ',
      );
    const shipped = this.lines.filter(
      (line) => line.warehouseId === warehouseId && line.shippedAt === null,
    );
    if (shipped.length === 0)
      throw new ReservationStateError(
        'Kho này không còn hàng nào cần giao cho lượt giữ hàng',
      );
    const at = inventoryDate(now);
    const lines = this.lines.map((line) =>
      shipped.includes(line) ? { ...line, shippedAt: at } : line,
    );
    return {
      reservation: this.change(
        {
          lines,
          status: lines.every((line) => line.shippedAt !== null)
            ? 'SHIPPED'
            : 'ALLOCATED',
        },
        now,
      ),
      shipped,
    };
  }

  takeBack(now: Date): {
    reservation: Reservation;
    returned: readonly Readonly<ReservationLine>[];
  } {
    if (this.status === 'RETURNED') return { reservation: this, returned: [] };
    if (this.status !== 'SHIPPED')
      throw new ReservationStateError(
        'Chỉ có thể nhận lại hàng của lượt giữ đã giao hết',
      );
    return {
      reservation: this.change({ status: 'RETURNED' }, now),
      returned: this.lines,
    };
  }

  release(now: Date): {
    reservation: Reservation;
    released: readonly Readonly<ReservationLine>[];
  } {
    if (this.status === 'RELEASED') return { reservation: this, released: [] };
    if (this.status !== 'ACTIVE' && this.status !== 'ALLOCATED')
      throw new ReservationStateError(
        'Chỉ có thể huỷ lượt giữ hàng đang hoạt động hoặc đã phân bổ',
      );
    return {
      reservation: this.change({ status: 'RELEASED', expiresAt: null }, now),
      released: this.heldLines,
    };
  }

  expire(now: Date): {
    reservation: Reservation;
    released: readonly Readonly<ReservationLine>[];
  } {
    if (!this.isExpired(now))
      throw new ReservationStateError('Lượt giữ hàng chưa hết hạn');
    return {
      reservation: this.change({ status: 'EXPIRED' }, now),
      released: this.heldLines,
    };
  }

  private change(
    changes: Partial<ReservationSnapshot>,
    now: Date,
  ): Reservation {
    return new Reservation({
      ...this.snapshot,
      ...changes,
      updatedAt: inventoryDate(now),
    });
  }
}
