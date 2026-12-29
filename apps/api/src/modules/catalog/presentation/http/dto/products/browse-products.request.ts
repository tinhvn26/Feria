import { IsString, MaxLength, ValidateIf } from 'class-validator';
import { ListProductsRequest } from './list-products.request.js';

export class BrowseProductsRequest extends ListProductsRequest {
  @ValidateIf((_object, value) => value !== undefined)
  @IsString({ message: '$property phải là chuỗi' })
  @MaxLength(2048, {
    message: '$property không được vượt quá $constraint1 ký tự',
  })
  cursor?: string;
}
