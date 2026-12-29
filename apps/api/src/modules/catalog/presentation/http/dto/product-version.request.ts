import { IsInt, Max, Min } from 'class-validator';

export class ProductVersionRequest {
  @IsInt({ message: '$property phải là số nguyên' })
  @Min(0, { message: '$property phải lớn hơn hoặc bằng $constraint1' })
  @Max(2147483646, { message: '$property phải nhỏ hơn hoặc bằng $constraint1' })
  version!: number;
}
