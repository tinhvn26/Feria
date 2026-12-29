import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsUUID } from 'class-validator';

export class AvailabilityQuery {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? value
          .split(',')
          .map((id) => id.trim())
          .filter(Boolean)
      : value,
  )
  @IsArray({ message: 'variantIds phải là danh sách ngăn cách bằng dấu phẩy.' })
  @ArrayMinSize(1, { message: 'variantIds cần ít nhất $constraint1 phần tử.' })
  @ArrayMaxSize(100, {
    message: 'variantIds chỉ được tối đa $constraint1 phần tử.',
  })
  @IsUUID('4', {
    each: true,
    message: 'Mỗi variantId phải là UUID phiên bản 4 hợp lệ.',
  })
  variantIds!: string[];
}
