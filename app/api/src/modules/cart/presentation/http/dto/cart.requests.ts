import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  MAX_CART_LINES,
  MAX_LINE_QUANTITY,
} from '../../../domain/entities/cart.js';

export class CartQuantityRequest {
  @IsInt({ message: 'quantity phải là số nguyên.' })
  @Min(1, { message: 'quantity phải lớn hơn hoặc bằng $constraint1.' })
  @Max(MAX_LINE_QUANTITY, {
    message: 'quantity phải nhỏ hơn hoặc bằng $constraint1.',
  })
  quantity!: number;
}

export class CartItemRequest extends CartQuantityRequest {
  @IsUUID('4', { message: '$property phải là UUID phiên bản 4 hợp lệ.' })
  variantId!: string;
}

export class MergeCartRequest {
  @IsArray({ message: 'lines phải là danh sách.' })
  @ArrayMinSize(1, { message: 'lines cần ít nhất $constraint1 phần tử.' })
  @ArrayMaxSize(MAX_CART_LINES, {
    message: 'lines chỉ được tối đa $constraint1 phần tử.',
  })
  @ValidateNested({ each: true })
  @Type(() => CartItemRequest)
  lines!: CartItemRequest[];
}
