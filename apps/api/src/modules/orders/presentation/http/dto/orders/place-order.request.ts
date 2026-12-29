import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { nullable } from '../../../../../../platform/http/request-fields.js';
import { CheckoutLineRequest } from './checkout-line.request.js';
import { ShippingAddressRequest } from './shipping-address.request.js';

export class PlaceOrderRequest {
  @Matches(/^[A-Za-z0-9_-]{8,100}$/, {
    message:
      'idempotencyKey gồm 8-100 chữ cái, chữ số, gạch ngang hoặc gạch dưới.',
  })
  idempotencyKey!: string;

  @IsArray({ message: 'lines phải là danh sách.' })
  @ArrayMinSize(1, { message: 'lines cần ít nhất $constraint1 phần tử.' })
  @ArrayMaxSize(100, { message: 'lines chỉ được tối đa $constraint1 phần tử.' })
  @ValidateNested({ each: true })
  @Type(() => CheckoutLineRequest)
  lines!: CheckoutLineRequest[];

  @ValidateNested()
  @Type(() => ShippingAddressRequest)
  shippingAddress!: ShippingAddressRequest;

  @ValidateIf(nullable)
  @IsString({ message: 'note phải là chuỗi ký tự.' })
  @MaxLength(500, { message: 'note không được vượt quá $constraint1 ký tự.' })
  note?: string | null;
}
