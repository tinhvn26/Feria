import { MAX_STOCK_QUANTITY } from '@feria/contracts';
import { IsInt, Max, Min } from 'class-validator';
import { StockChangeRequest } from './stock-change.request.js';

export class ReceiveStockRequest extends StockChangeRequest {
  @IsInt({ message: 'quantity phải là số nguyên.' })
  @Min(1, { message: 'quantity phải lớn hơn hoặc bằng $constraint1.' })
  @Max(MAX_STOCK_QUANTITY, {
    message: 'quantity phải nhỏ hơn hoặc bằng $constraint1.',
  })
  quantity!: number;
}
