import { Transform } from 'class-transformer';
import { IsEmail, MaxLength } from 'class-validator';

export class AccountEmailRequest {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsEmail({}, { message: 'email phải là địa chỉ email hợp lệ' })
  @MaxLength(254, { message: 'email không được dài quá 254 ký tự' })
  email!: string;
}
