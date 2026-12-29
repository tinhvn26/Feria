import { MAX_STOCK_QUANTITY } from '@feria/contracts';
import { Transform } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { trim, uuid } from '../../../../../../platform/http/request-fields.js';

export class TransferStockRequest {
  @IsUUID('4', uuid)
  fromWarehouseId!: string;

  @IsUUID('4', uuid)
  toWarehouseId!: string;

  @IsUUID('4', uuid)
  variantId!: string;

  @IsInt({ message: 'quantity phải là số nguyên.' })
  @Min(1, { message: 'quantity phải lớn hơn hoặc bằng $constraint1.' })
  @Max(MAX_STOCK_QUANTITY, {
    message: 'quantity phải nhỏ hơn hoặc bằng $constraint1.',
  })
  quantity!: number;

  @Transform(trim)
  @IsString({ message: 'reason phải là chuỗi ký tự.' })
  @IsNotEmpty({ message: 'reason không được để trống.' })
  @MaxLength(200, { message: 'reason không được vượt quá $constraint1 ký tự.' })
  reason!: string;
}
