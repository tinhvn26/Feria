import { MAX_DEFINITIONS, SLUG, SLUG_MAX } from '@feria/contracts';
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
import { CategoryAttributeDefinitionRequest } from './category-attribute-definition.request.js';

export class UpdateCategoryRequest extends ProductVersionRequest {
  @ValidateIf((_object, value) => value !== undefined && value !== null)
  @IsUUID('4', {
    message: '$property phải là UUID phiên bản $constraint1 hợp lệ',
  })
  parentId?: string | null;
  @ValidateIf((_object, value) => value !== undefined)
  @IsArray({ message: '$property phải là mảng' })
  @ArrayMaxSize(MAX_DEFINITIONS, {
    message: '$property không được có quá $constraint1 phần tử',
  })
  @ValidateNested({
    each: true,
    message: 'Mỗi phần tử của $property phải là đối tượng hợp lệ',
  })
  @Type(() => CategoryAttributeDefinitionRequest)
  attributeDefinitions?: CategoryAttributeDefinitionRequest[];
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
