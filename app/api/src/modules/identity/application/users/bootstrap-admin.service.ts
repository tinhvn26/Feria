import {
  isUserActive,
  promoteToFirstAdministrator,
} from '../../domain/entities/user.js';
import { isValidEmail } from '../../domain/policies/user-input.policy.js';
import type { UserTransactions } from '../ports/user.repository.js';

export interface BootstrapAdminResult {
  id: string;
  email: string;
  alreadyAdmin: boolean;
}

export class BootstrapAdminService {
  constructor(
    private readonly users: UserTransactions,
    private readonly clock: { now(): Date },
  ) {}

  async run(email: string): Promise<BootstrapAdminResult> {
    const emailNormalized = email.trim().toLowerCase();
    if (!isValidEmail(emailNormalized)) {
      throw new Error('Cần email hợp lệ của một tài khoản đã tồn tại');
    }
    return this.users.transaction({ emailNormalized }, async (store) => {
      const user = await store.findByEmail(emailNormalized);
      if (!user || !isUserActive(user))
        throw new Error(
          'Cần tài khoản đang hoạt động, chưa bị xoá với email này',
        );
      const now = this.clock.now();
      const next = promoteToFirstAdministrator(user, now);
      const result = { id: user.id, email: user.emailNormalized };
      if (next === user) return { ...result, alreadyAdmin: true };
      if ((await store.countActiveAdministrators()) > 0)
        throw new Error('Đã có quản trị viên đang hoạt động; hãy dùng API quản trị để quản lý vai trò');
      await store.save(next, user.authVersion);
      await store.revokeCredentials(user.id, now);
      return { ...result, alreadyAdmin: false };
    });
  }
}
