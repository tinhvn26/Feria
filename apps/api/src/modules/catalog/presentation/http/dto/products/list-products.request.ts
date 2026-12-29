import { type Sort, SORTS } from '@feria/contracts';
import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsObject,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { trim } from '../../../../../../platform/http/request-fields.js';

export class ListProductsRequest {
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID('4', {
    message: '$property phải là UUID phiên bản $constraint1 hợp lệ',
  })
  brandId?: string;
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID('4', {
    message: '$property phải là UUID phiên bản $constraint1 hợp lệ',
  })
  shopId?: string;
  @ValidateIf((_object, value) => value !== undefined)
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string' || value.length > 4096) return value;
    try {
      return JSON.parse(value) as unknown;
    } catch {
      return value;
    }
  })
  @IsObject({ message: '$property phải là đối tượng' })
  attributes?: Record<string, string>;
  @Type(() => Number)
  @IsInt({ message: '$property phải là số nguyên' })
  @Min(1, { message: '$property phải lớn hơn hoặc bằng $constraint1' })
  @Max(2147483647, { message: '$property phải nhỏ hơn hoặc bằng $constraint1' })
  page = 1;

  @Type(() => Number)
  @IsInt({ message: '$property phải là số nguyên' })
  @Min(1, { message: '$property phải lớn hơn hoặc bằng $constraint1' })
  @Max(100, { message: '$property phải nhỏ hơn hoặc bằng $constraint1' })
  limit = 20;

  @ValidateIf((_object, value) => value !== undefined)
  @Transform(trim)
  @IsString({ message: '$property phải là chuỗi' })
  @MaxLength(100, {
    message: '$property không được vượt quá $constraint1 ký tự',
  })
  q?: string;

  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID('4', {
    message: '$property phải là UUID phiên bản $constraint1 hợp lệ',
  })
  categoryId?: string;

  @ValidateIf((_object, value) => value !== undefined)
  @Type(() => Number)
  @IsInt({ message: '$property phải là số nguyên' })
  @Min(0, { message: '$property phải lớn hơn hoặc bằng $constraint1' })
  @Max(2147483647, { message: '$property phải nhỏ hơn hoặc bằng $constraint1' })
  minPrice?: number;

  @ValidateIf((_object, value) => value !== undefined)
  @Type(() => Number)
  @IsInt({ message: '$property phải là số nguyên' })
  @Min(0, { message: '$property phải lớn hơn hoặc bằng $constraint1' })
  @Max(2147483647, { message: '$property phải nhỏ hơn hoặc bằng $constraint1' })
  maxPrice?: number;

  @IsIn(SORTS, {
    message: '$property phải là một trong các giá trị: $constraint1',
  })
  sort: Sort = 'newest';
}
