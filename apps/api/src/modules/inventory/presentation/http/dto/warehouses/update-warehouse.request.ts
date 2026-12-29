import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  optional,
  trim,
} from '../../../../../../platform/http/request-fields.js';
import { VersionedRequest } from './versioned.request.js';

export class UpdateWarehouseRequest extends VersionedRequest {
  @ValidateIf(optional)
  @Transform(trim)
  @IsString({ message: 'name phải là chuỗi ký tự.' })
  @IsNotEmpty({ message: 'name không được để trống.' })
  @MaxLength(100, { message: 'name không được vượt quá $constraint1 ký tự.' })
  name?: string;

  @ValidateIf(optional)
  @IsInt({ message: 'priority phải là số nguyên.' })
  @Min(0, { message: 'priority phải lớn hơn hoặc bằng $constraint1.' })
  @Max(1000, { message: 'priority phải nhỏ hơn hoặc bằng $constraint1.' })
  priority?: number;

  @ValidateIf(optional)
  @IsBoolean({ message: 'isActive phải là true hoặc false.' })
  isActive?: boolean;
}
