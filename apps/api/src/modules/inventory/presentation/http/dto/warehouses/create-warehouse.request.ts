import { WAREHOUSE_CODE } from '@feria/contracts';
import { Transform } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  optional,
  trim,
} from '../../../../../../platform/http/request-fields.js';

export class CreateWarehouseRequest {
  @Transform(trim)
  @IsString({ message: 'name phải là chuỗi ký tự.' })
  @IsNotEmpty({ message: 'name không được để trống.' })
  @MaxLength(100, { message: 'name không được vượt quá $constraint1 ký tự.' })
  name!: string;

  @Transform(trim)
  @Matches(WAREHOUSE_CODE, {
    message:
      'code gồm 1-32 chữ cái, chữ số, gạch ngang hoặc gạch dưới và phải bắt đầu bằng chữ hoặc số.',
  })
  code!: string;

  @ValidateIf(optional)
  @IsInt({ message: 'priority phải là số nguyên.' })
  @Min(0, { message: 'priority phải lớn hơn hoặc bằng $constraint1.' })
  @Max(1000, { message: 'priority phải nhỏ hơn hoặc bằng $constraint1.' })
  priority?: number;
}
