import { MAX_IMAGES } from '@feria/contracts';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { trim } from '../../../../../../platform/http/request-fields.js';
import { ProductVersionRequest } from '../product-version.request.js';
import { ProductImageRequest } from '../products/product-image.request.js';

export class AddVariantRequest extends ProductVersionRequest {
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
  @Transform(trim)
  @IsString({ message: '$property phải là chuỗi' })
  @IsNotEmpty({ message: '$property không được để trống' })
  @MaxLength(64, {
    message: '$property không được vượt quá $constraint1 ký tự',
  })
  sku!: string;

  @Transform(trim)
  @IsString({ message: '$property phải là chuỗi' })
  @IsNotEmpty({ message: '$property không được để trống' })
  @MaxLength(120, {
    message: '$property không được vượt quá $constraint1 ký tự',
  })
  name!: string;

  @IsInt({ message: '$property phải là số nguyên' })
  @Min(0, { message: '$property phải lớn hơn hoặc bằng $constraint1' })
  @Max(2147483647, { message: '$property phải nhỏ hơn hoặc bằng $constraint1' })
  priceAmount!: number;

  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean({ message: '$property phải là giá trị true hoặc false' })
  isActive?: boolean;

  @ValidateIf((_object, value) => value !== undefined)
  @IsObject({ message: '$property phải là đối tượng' })
  attributes?: Record<string, string>;
}
