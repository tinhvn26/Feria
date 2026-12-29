import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';
import { trim } from '../../../../../../platform/http/request-fields.js';

export class ShippingAddressRequest {
  @Transform(trim)
  @IsString({ message: 'recipientName phải là chuỗi ký tự.' })
  @IsNotEmpty({ message: 'recipientName không được để trống.' })
  @MaxLength(100, {
    message: 'recipientName không được vượt quá $constraint1 ký tự.',
  })
  recipientName!: string;

  @Matches(/^\+?[0-9]{7,15}$/, {
    message: 'phoneNumber phải gồm 7-15 chữ số, có thể bắt đầu bằng dấu +.',
  })
  phoneNumber!: string;

  @Transform(trim)
  @IsString({ message: 'addressLine phải là chuỗi ký tự.' })
  @MaxLength(300, {
    message: 'addressLine không được vượt quá $constraint1 ký tự.',
  })
  @Matches(/^[\s\S]{5,}$/, { message: 'addressLine cần ít nhất 5 ký tự.' })
  addressLine!: string;
}
