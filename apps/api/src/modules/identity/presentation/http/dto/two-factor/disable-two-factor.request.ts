import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { EnableTwoFactorRequest } from './enable-two-factor.request.js';

export class DisableTwoFactorRequest extends EnableTwoFactorRequest {
  @IsString({ message: 'currentPassword phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'currentPassword không được để trống' })
  @MaxLength(128, { message: 'currentPassword không được dài quá 128 ký tự' })
  currentPassword!: string;
}
