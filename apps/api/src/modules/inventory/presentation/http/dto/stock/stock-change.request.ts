import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, IsUUID, MaxLength } from 'class-validator';
import { trim, uuid } from '../../../../../../platform/http/request-fields.js';

export class StockChangeRequest {
  @IsUUID('4', uuid)
  warehouseId!: string;

  @IsUUID('4', uuid)
  variantId!: string;

  @Transform(trim)
  @IsString({ message: 'reason phải là chuỗi ký tự.' })
  @IsNotEmpty({ message: 'reason không được để trống.' })
  @MaxLength(200, { message: 'reason không được vượt quá $constraint1 ký tự.' })
  reason!: string;
}
