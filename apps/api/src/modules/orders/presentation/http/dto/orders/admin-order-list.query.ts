import { IsUUID, Matches, ValidateIf } from 'class-validator';
import {
  optional,
  uuid,
} from '../../../../../../platform/http/request-fields.js';
import { OrderListQuery } from './order-list.query.js';

export class AdminOrderListQuery extends OrderListQuery {
  @ValidateIf(optional)
  @Matches(/^[0-9a-f]{8}$/i, {
    message: 'code phải là 8 ký tự đầu của mã đơn.',
  })
  code?: string;

  @ValidateIf(optional)
  @Matches(
    /^(platform|[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i,
    { message: 'shopId phải là UUID phiên bản 4 hợp lệ hoặc "platform".' },
  )
  shopId?: string;

  @ValidateIf(optional)
  @IsUUID('4', uuid)
  buyerId?: string;
}
