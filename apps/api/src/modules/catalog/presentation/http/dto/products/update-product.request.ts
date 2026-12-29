import { MAX_IMAGES, SLUG, SLUG_MAX } from '@feria/contracts';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsNotEmpty,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  trim,
  trimLowerCase,
} from '../../../../../../platform/http/request-fields.js';
import { ProductVersionRequest } from '../product-version.request.js';
import { ProductImageRequest } from './product-image.request.js';

export class UpdateProductRequest extends ProductVersionRequest {
  @ValidateIf((_object, value) => value !== undefined && value !== null)
  @IsUUID('4', {
    message: '$property phải là UUID phiên bản $constraint1 hợp lệ',
  })
  brandId?: string | null;
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID('4', {
    message: '$property phải là UUID phiên bản $constraint1 hợp lệ',
  })
  categoryId?: string;

  @ValidateIf((_object, value) => value !== undefined)
  @Transform(trim)
  @IsString({ message: '$property phải là chuỗi' })
  @IsNotEmpty({ message: '$property không được để trống' })
  @MaxLength(160, {
    message: '$property không được vượt quá $constraint1 ký tự',
  })
  name?: string;

  @ValidateIf((_object, value) => value !== undefined)
  @Transform(trimLowerCase)
  @IsString({ message: '$property phải là chuỗi' })
  @Matches(SLUG, {
    message:
      '$property chỉ được gồm các nhóm chữ thường không dấu hoặc chữ số, ngăn cách bằng một dấu gạch ngang',
  })
  @MaxLength(SLUG_MAX, {
    message: '$property không được vượt quá $constraint1 ký tự',
  })
  slug?: string;

  @ValidateIf((_object, value) => value !== undefined)
  @IsString({ message: '$property phải là chuỗi' })
  @MaxLength(5000, {
    message: '$property không được vượt quá $constraint1 ký tự',
  })
  description?: string;

  @ValidateIf((_object, value) => value !== undefined)
  @IsArray({ message: '$property phải là mảng' })
  @ArrayMaxSize(MAX_IMAGES, {
    message: '$property không được có quá $constraint1 phần tử',
  })
  @ValidateNested({
    each: true,
    message: 'Mỗi phần tử của $property phải là đối tượng hợp lệ',
  })
  @Type(() => ProductImageRequest)
  images?: ProductImageRequest[];
}
