import { IsInt, IsUUID, Max, Min, ValidateIf } from 'class-validator';
import {
  optional,
  uuid,
} from '../../../../../../platform/http/request-fields.js';

export class CheckoutLineRequest {
  @IsUUID('4', uuid)
  variantId!: string;

  @IsInt({ message: 'quantity phải là số nguyên.' })
  @Min(1, { message: 'quantity phải lớn hơn hoặc bằng $constraint1.' })
  @Max(999, { message: 'quantity phải nhỏ hơn hoặc bằng $constraint1.' })
  quantity!: number;

  @ValidateIf(optional)
  expectedUnitPriceAmount?: number;
}
