import { PRODUCT_STATUSES } from '@feria/contracts';
import { IsIn, ValidateIf } from 'class-validator';
import type { ProductStatus } from '../../../../domain/entities/product.js';
import { ListProductsRequest } from './list-products.request.js';

export class AdminListProductsRequest extends ListProductsRequest {
  @ValidateIf((_object, value) => value !== undefined)
  @IsIn(PRODUCT_STATUSES, {
    message: '$property phải là một trong các giá trị: $constraint1',
  })
  status?: ProductStatus;
}
