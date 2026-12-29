import {
  IsInt,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  nullable,
  uuid,
} from '../../../../../../platform/http/request-fields.js';

export class ReviewOrderLineRequest {
  @IsUUID('4', uuid)
  variantId!: string;

  @IsInt({ message: 'rating phải là số nguyên.' })
  @Min(1, { message: 'rating phải lớn hơn hoặc bằng $constraint1.' })
  @Max(5, { message: 'rating phải nhỏ hơn hoặc bằng $constraint1.' })
  rating!: number;

  @ValidateIf(nullable)
  @IsString({ message: 'comment phải là chuỗi ký tự.' })
  @MaxLength(1000, {
    message: 'comment không được vượt quá $constraint1 ký tự.',
  })
  comment?: string | null;
}
