import {
  IsString,
  IsUrl,
  IsUUID,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class ProductImageRequest {
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID('4', {
    message: '$property phải là UUID phiên bản $constraint1 hợp lệ',
  })
  assetId?: string;
  @ValidateIf((_object, value) => value !== undefined)
  @IsUrl(
    {
      protocols: ['http', 'https'],
      require_protocol: true,
      disallow_auth: true,
    },
    {
      message:
        '$property phải là URL HTTP hoặc HTTPS hợp lệ và không chứa thông tin đăng nhập',
    },
  )
  @MaxLength(2048, {
    message: '$property không được vượt quá $constraint1 ký tự',
  })
  thumbnailUrl?: string;
  @IsString({ message: '$property phải là chuỗi' })
  @IsUrl(
    {
      protocols: ['http', 'https'],
      require_protocol: true,
      require_tld: false,
      disallow_auth: true,
    },
    {
      message:
        '$property phải là URL HTTP hoặc HTTPS hợp lệ và không chứa thông tin đăng nhập',
    },
  )
  @MaxLength(2048, {
    message: '$property không được vượt quá $constraint1 ký tự',
  })
  url!: string;

  @ValidateIf((_object, value) => value !== undefined)
  @IsString({ message: '$property phải là chuỗi' })
  @MaxLength(200, {
    message: '$property không được vượt quá $constraint1 ký tự',
  })
  alt?: string;
}
