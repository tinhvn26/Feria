import { MAX_SUMMARY_DAYS } from '@feria/contracts';
import { Type } from 'class-transformer';
import { IsInt, Max, Min, ValidateIf } from 'class-validator';
import { optional } from '../../../../../../platform/http/request-fields.js';

export class OrderSummaryQuery {
  @ValidateIf(optional)
  @Type(() => Number)
  @IsInt({ message: 'days phải là số nguyên.' })
  @Min(1, { message: 'days phải lớn hơn hoặc bằng $constraint1.' })
  @Max(MAX_SUMMARY_DAYS, {
    message: 'days phải nhỏ hơn hoặc bằng $constraint1.',
  })
  days?: number;
}
