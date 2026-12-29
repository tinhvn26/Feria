import { IsString, MaxLength } from 'class-validator';

export class AccountActionTokenRequest {
  @IsString({ message: 'token phải là chuỗi ký tự' })
  @MaxLength(128, { message: 'token không được dài quá 128 ký tự' })
  token!: string;
}
