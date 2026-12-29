import { MAX_STOCK_QUANTITY } from '@feria/contracts';
import { Type } from 'class-transformer';
import { IsInt, IsUUID, Max, Min, ValidateIf } from 'class-validator';
import {
  optional,
  uuid,
} from '../../../../../../platform/http/request-fields.js';

export class OverviewQuery {
  @ValidateIf(optional)
  @IsUUID('4', uuid)
  shopId?: string;

  @ValidateIf(optional)
  @Type(() => Number)
  @IsInt({ message: 'maxAvailable phải là số nguyên.' })
  @Min(0, { message: 'maxAvailable phải lớn hơn hoặc bằng $constraint1.' })
  @Max(MAX_STOCK_QUANTITY, {
    message: 'maxAvailable phải nhỏ hơn hoặc bằng $constraint1.',
  })
  maxAvailable?: number;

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
