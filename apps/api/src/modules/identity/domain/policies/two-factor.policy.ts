import type { UserRole } from '../types/user-role.type.js';

export function mustSetUpTwoFactor(
  account: { role: UserRole; twoFactorEnabled: boolean },
  requiredForAdmins: boolean,
): boolean {
  return (
    requiredForAdmins && account.role === 'ADMIN' && !account.twoFactorEnabled
  );
}
