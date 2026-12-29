import {
  InsufficientStockError,
  InventoryValidationError,
} from '../errors/inventory.errors.js';
import {
  MAX_STOCK_QUANTITY,
  inventoryDate,
  inventoryId,
  positiveQuantity,
} from '../policies/inventory-input.policy.js';

export interface StockSnapshot {
  id: string;
  warehouseId: string;
  variantId: string;
  onHand: number;
  reserved: number;
  version: number;
  updatedAt: Date;
}

export class Stock {
  private constructor(private readonly snapshot: Readonly<StockSnapshot>) {}

  static create(input: {
    id: string;
    warehouseId: string;
    variantId: string;
    now: Date;
  }): Stock {
    return new Stock({
      id: inventoryId(input.id, 'mã tồn kho'),
      warehouseId: inventoryId(input.warehouseId, 'mã kho'),
      variantId: inventoryId(input.variantId, 'mã biến thể'),
      onHand: 0,
      reserved: 0,
      version: 0,
      updatedAt: inventoryDate(input.now),
    });
  }

  static restore(snapshot: StockSnapshot): Stock {
    return new Stock({ ...snapshot });
  }

  toSnapshot(): StockSnapshot {
    return { ...this.snapshot };
  }

  get id() {
    return this.snapshot.id;
  }
  get warehouseId() {
    return this.snapshot.warehouseId;
  }
  get variantId() {
    return this.snapshot.variantId;
  }
  get onHand() {
    return this.snapshot.onHand;
  }
  get reserved() {
    return this.snapshot.reserved;
  }
  get available() {
    return this.onHand - this.reserved;
  }
  get version() {
    return this.snapshot.version;
  }

  receive(quantity: number, now: Date): Stock {
    return this.change(
      this.onHand + positiveQuantity(quantity),
      this.reserved,
      now,
    );
  }

  adjust(delta: number, now: Date): Stock {
    if (
      !Number.isSafeInteger(delta) ||
      delta === 0 ||
      Math.abs(delta) > MAX_STOCK_QUANTITY
    )
      throw new InventoryValidationError(
        'Số lượng điều chỉnh phải là số nguyên khác 0',
      );
    return this.change(this.onHand + delta, this.reserved, now);
  }

  reserve(quantity: number, now: Date): Stock {
    if (this.available < positiveQuantity(quantity))
      throw new InsufficientStockError();
    return this.change(this.onHand, this.reserved + quantity, now);
  }

  release(quantity: number, now: Date): Stock {
    return this.change(
      this.onHand,
      this.reserved - positiveQuantity(quantity),
      now,
    );
  }

  ship(quantity: number, now: Date): Stock {
    positiveQuantity(quantity);
    return this.change(this.onHand - quantity, this.reserved - quantity, now);
  }

  private change(onHand: number, reserved: number, now: Date): Stock {
    if (onHand > MAX_STOCK_QUANTITY)
      throw new InventoryValidationError(
        `Tồn kho thực tế không được vượt quá ${MAX_STOCK_QUANTITY}`,
      );
    if (reserved < 0 || onHand < reserved)
      throw new InsufficientStockError(
        'On-hand stock cannot fall below the reserved quantity',
      );
    return new Stock({
      ...this.snapshot,
      onHand,
      reserved,
      updatedAt: inventoryDate(now),
    });
  }
}
