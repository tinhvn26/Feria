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
} from '../../../../../platform/http/request-fields.js';
import { ShopVersionRequest } from './shop-version.request.js';

export class UpdateShopRequest extends ShopVersionRequest {
  @ValidateIf((_object, value) => value !== undefined)
  @Transform(trim)
  @IsString({ message: 'name phải là chuỗi ký tự.' })
  @IsNotEmpty({ message: 'name không được để trống.' })
  @MaxLength(100, { message: 'name không được vượt quá $constraint1 ký tự.' })
  name?: string;
  @ValidateIf((_object, value) => value !== undefined)
  @Transform(trimLowerCase)
  @IsString({ message: 'slug phải là chuỗi ký tự.' })
  @Matches(SLUG, {
    message:
      'slug chỉ được chứa chữ cái thường, chữ số và dấu gạch ngang; không được bắt đầu, kết thúc hoặc có hai dấu gạch ngang liên tiếp.',
  })
  @MaxLength(SLUG_MAX, {
    message: 'slug không được vượt quá $constraint1 ký tự.',
  })
  slug?: string;
}
