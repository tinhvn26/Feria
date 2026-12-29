import { IsIn } from 'class-validator';
import type { UserStatus } from '../../../../domain/types/user-status.type.js';

export class UpdateUserStatusRequest {
  @IsIn(['ACTIVE', 'LOCKED'], {
    message: 'status chỉ được là ACTIVE hoặc LOCKED',
  })
  status!: UserStatus;
}
