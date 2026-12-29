import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsString,
  MaxLength,
} from 'class-validator';

export class CategoryAttributeDefinitionRequest {
  @IsString({ message: '$property phải là chuỗi' })
  @MaxLength(40, {
    message: '$property không được vượt quá $constraint1 ký tự',
  })
  key!: string;
  @IsArray({ message: '$property phải là mảng' })
  @ArrayMaxSize(50, {
    message: '$property không được có quá $constraint1 phần tử',
  })
  @IsString({ each: true, message: 'Mỗi phần tử của $property phải là chuỗi' })
  @MaxLength(80, {
    each: true,
    message: 'Mỗi phần tử của $property không được vượt quá $constraint1 ký tự',
  })
  values!: string[];
  @IsBoolean({ message: '$property phải là giá trị true hoặc false' })
  required!: boolean;
}
