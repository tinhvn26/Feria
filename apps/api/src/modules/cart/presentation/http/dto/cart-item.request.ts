import { IsUUID } from 'class-validator';
import { CartQuantityRequest } from './cart-quantity.request.js';

export class CartItemRequest extends CartQuantityRequest {
  @IsUUID('4', { message: '$property phải là UUID phiên bản 4 hợp lệ.' })
  variantId!: string;
}
