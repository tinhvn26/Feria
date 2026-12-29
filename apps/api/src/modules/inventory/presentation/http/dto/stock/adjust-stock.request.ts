import { MAX_STOCK_QUANTITY } from '@feria/contracts';
import { IsInt, Max, Min } from 'class-validator';
import { StockChangeRequest } from './stock-change.request.js';

export class AdjustStockRequest extends StockChangeRequest {
  @IsInt({ message: 'quantityDelta phải là số nguyên.' })
  @Min(-MAX_STOCK_QUANTITY, {
    message: 'quantityDelta phải lớn hơn hoặc bằng $constraint1.',
  })
  @Max(MAX_STOCK_QUANTITY, {
    message: 'quantityDelta phải nhỏ hơn hoặc bằng $constraint1.',
  })
  quantityDelta!: number;

  @IsInt({ message: 'version phải là số nguyên.' })
  @Min(0, { message: 'version phải lớn hơn hoặc bằng $constraint1.' })
  @Max(2147483646, { message: 'version phải nhỏ hơn hoặc bằng $constraint1.' })
  version!: number;
}
