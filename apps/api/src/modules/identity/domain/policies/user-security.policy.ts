import { LastAdminError } from '../errors/users.errors.js';

export interface UserSecurityState {
  role: string;
  status: string;
  deletedAt: Date | null;
}

export function isActiveAdministrator(user: UserSecurityState | null): boolean {
  return (
    user !== null &&
    user.role === 'ADMIN' &&
    user.status === 'ACTIVE' &&
    user.deletedAt === null
  );
}

export function assertKeepsAdministrator(
  before: UserSecurityState,
  after: UserSecurityState,
  activeAdministratorCount: number,
): void {
  if (
    isActiveAdministrator(before) &&
    !isActiveAdministrator(after) &&
    activeAdministratorCount <= 1
  ) {
    throw new LastAdminError();
  }
}
