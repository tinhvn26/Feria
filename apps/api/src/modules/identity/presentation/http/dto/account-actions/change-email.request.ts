import { Transform } from 'class-transformer';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class ChangeEmailRequest {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsEmail({}, { message: 'newEmail phải là địa chỉ email hợp lệ' })
  @MaxLength(254, { message: 'newEmail không được dài quá 254 ký tự' })
  newEmail!: string;

  @IsString({ message: 'currentPassword phải là chuỗi ký tự' })
  @MinLength(1, { message: 'currentPassword phải có ít nhất 1 ký tự' })
  @MaxLength(128, { message: 'currentPassword không được dài quá 128 ký tự' })
  currentPassword!: string;
}
