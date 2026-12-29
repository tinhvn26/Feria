import { IsInt, Max, Min } from 'class-validator';
import { MAX_LINE_QUANTITY } from '../../../domain/entities/cart.js';

export class CartQuantityRequest {
  @IsInt({ message: 'quantity phải là số nguyên.' })
  @Min(1, { message: 'quantity phải lớn hơn hoặc bằng $constraint1.' })
  @Max(MAX_LINE_QUANTITY, {
    message: 'quantity phải nhỏ hơn hoặc bằng $constraint1.',
  })
  quantity!: number;
}
