import { IsString, MaxLength, ValidateIf } from 'class-validator';
import { nullable } from '../../../../../../platform/http/request-fields.js';
import { OrderVersionRequest } from './order-version.request.js';

export class BuyerCancelRequest extends OrderVersionRequest {
  @ValidateIf(nullable)
  @IsString({ message: 'reason phải là chuỗi ký tự.' })
  @MaxLength(200, { message: 'reason không được vượt quá $constraint1 ký tự.' })
  reason?: string | null;
}
