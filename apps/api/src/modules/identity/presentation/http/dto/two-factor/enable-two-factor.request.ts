import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class EnableTwoFactorRequest {
  @IsString({ message: 'code phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'code không được để trống' })
  @MaxLength(40, { message: 'code không được dài quá 40 ký tự' })
  code!: string;
}
