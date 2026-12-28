import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class SetUpTwoFactorRequest {
  @IsString({ message: 'currentPassword phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'currentPassword không được để trống' })
  @MaxLength(128, { message: 'currentPassword không được dài quá 128 ký tự' })
  currentPassword!: string;
}

export class EnableTwoFactorRequest {
  @IsString({ message: 'code phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'code không được để trống' })
  @MaxLength(40, { message: 'code không được dài quá 40 ký tự' })
  code!: string;
}

export class DisableTwoFactorRequest extends EnableTwoFactorRequest {
  @IsString({ message: 'currentPassword phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'currentPassword không được để trống' })
  @MaxLength(128, { message: 'currentPassword không được dài quá 128 ký tự' })
  currentPassword!: string;
}
