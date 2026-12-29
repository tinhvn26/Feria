import { Type } from 'class-transformer';
import { IsInt, IsUUID, Max, Min, ValidateIf } from 'class-validator';
import {
  optional,
  uuid,
} from '../../../../../../platform/http/request-fields.js';

export class StockQuery {
  @ValidateIf(optional)
  @IsUUID('4', uuid)
  warehouseId?: string;

  @ValidateIf(optional)
  @IsUUID('4', uuid)
  variantId?: string;

  @Type(() => Number)
  @IsInt({ message: 'page phải là số nguyên.' })
  @Min(1, { message: 'page phải lớn hơn hoặc bằng $constraint1.' })
  @Max(2147483647, { message: 'page phải nhỏ hơn hoặc bằng $constraint1.' })
  page = 1;

  @Type(() => Number)
  @IsInt({ message: 'limit phải là số nguyên.' })
  @Min(1, { message: 'limit phải lớn hơn hoặc bằng $constraint1.' })
  @Max(100, { message: 'limit phải nhỏ hơn hoặc bằng $constraint1.' })
  limit = 20;
}
