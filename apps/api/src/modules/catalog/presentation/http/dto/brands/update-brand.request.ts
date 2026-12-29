import { SLUG, SLUG_MAX } from '@feria/contracts';
import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import {
  trim,
  trimLowerCase,
} from '../../../../../../platform/http/request-fields.js';
import { ProductVersionRequest } from '../product-version.request.js';

export class UpdateBrandRequest extends ProductVersionRequest {
  @ValidateIf((_object, value) => value !== undefined)
  @Transform(trim)
  @IsString({ message: '$property phải là chuỗi' })
  @IsNotEmpty({ message: '$property không được để trống' })
  @MaxLength(100, {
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
}
