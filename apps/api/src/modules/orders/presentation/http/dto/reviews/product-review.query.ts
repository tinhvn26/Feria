import { Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { optional } from '../../../../../../platform/http/request-fields.js';

export class ProductReviewQuery {
  @IsString({ message: 'productId phải là chuỗi ký tự.' })
  @IsNotEmpty({ message: 'productId không được để trống.' })
  @MaxLength(100, {
    message: 'productId không được vượt quá $constraint1 ký tự.',
  })
  productId!: string;

  @ValidateIf(optional)
  @Type(() => Number)
  @IsInt({ message: 'page phải là số nguyên.' })
  @Min(1, { message: 'page phải lớn hơn hoặc bằng $constraint1.' })
  @Max(2147483647, { message: 'page phải nhỏ hơn hoặc bằng $constraint1.' })
  page?: number;

  @ValidateIf(optional)
  @Type(() => Number)
  @IsInt({ message: 'limit phải là số nguyên.' })
  @Min(1, { message: 'limit phải lớn hơn hoặc bằng $constraint1.' })
  @Max(100, { message: 'limit phải nhỏ hơn hoặc bằng $constraint1.' })
  limit?: number;
}
