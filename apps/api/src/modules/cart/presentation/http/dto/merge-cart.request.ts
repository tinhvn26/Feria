import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { MAX_CART_LINES } from '../../../domain/entities/cart.js';
import { CartItemRequest } from './cart-item.request.js';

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
