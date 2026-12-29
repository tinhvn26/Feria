import { SHOP_STATUSES } from '@feria/contracts';
import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { trim } from '../../../../../platform/http/request-fields.js';
import type { ShopStatus } from '../../../domain/entities/shop.js';

export class ListShopsRequest {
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

  @IsOptional()
  @Transform(trim)
  @IsString({ message: 'q phải là chuỗi ký tự.' })
  @MaxLength(100, { message: 'q không được vượt quá $constraint1 ký tự.' })
  q?: string;

  @IsOptional()
  @IsIn(SHOP_STATUSES, {
    message: 'status phải là ACTIVE hoặc SUSPENDED.',
  })
  status?: ShopStatus;
}
