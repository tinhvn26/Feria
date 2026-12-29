import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { trim } from '../../../../../../platform/http/request-fields.js';
import { OrderVersionRequest } from './order-version.request.js';

export class SellerCancelRequest extends OrderVersionRequest {
  @Transform(trim)
  @IsString({ message: 'reason phải là chuỗi ký tự.' })
  @IsNotEmpty({ message: 'reason không được để trống.' })
  @MaxLength(200, { message: 'reason không được vượt quá $constraint1 ký tự.' })
  reason!: string;
}
