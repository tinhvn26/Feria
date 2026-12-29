import { SHOP_STATUSES } from '@feria/contracts';
import { IsIn } from 'class-validator';
import type { ShopStatus } from '../../../domain/entities/shop.js';
import { ShopVersionRequest } from './shop-version.request.js';

export class UpdateShopStatusRequest extends ShopVersionRequest {
  @IsIn(SHOP_STATUSES, {
    message: 'status phải là ACTIVE hoặc SUSPENDED.',
  })
  status!: ShopStatus;
}
