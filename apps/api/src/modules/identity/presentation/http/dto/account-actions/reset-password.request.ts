import { IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { PASSWORD_RESET_CODE_PATTERN } from '../../../../domain/policies/account-action.policy.js';
import { AccountEmailRequest } from './account-email.request.js';

export class ResetPasswordRequest extends AccountEmailRequest {
  @IsString({ message: 'otp phải là chuỗi ký tự' })
  @Matches(PASSWORD_RESET_CODE_PATTERN, {
    message: 'otp phải là mã gồm đúng 8 ký tự trong email',
  })
  otp!: string;

  @IsString({ message: 'newPassword phải là chuỗi ký tự' })
  @MinLength(8, { message: 'newPassword phải có ít nhất 8 ký tự' })
  @MaxLength(128, { message: 'newPassword không được dài quá 128 ký tự' })
  newPassword!: string;
}
