import { IsIn } from 'class-validator';
import {
  USER_ROLES,
  type UserRole,
} from '../../../../domain/types/user-role.type.js';

export class UpdateUserRoleRequest {
  @IsIn(USER_ROLES, {
    message: 'role chỉ được là ADMIN, EMPLOYER hoặc CUSTOMER',
  })
  role!: UserRole;
}
