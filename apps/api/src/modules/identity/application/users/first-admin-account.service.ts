import { createUser } from '../../domain/entities/user.js';
import {
  GuessablePasswordError,
  InvalidRegistrationInputError,
} from '../../domain/errors/auth.errors.js';
import { isGuessablePassword } from '../../domain/policies/password-strength.policy.js';
import { isValidPassword } from '../../domain/policies/user-input.policy.js';
import type { PasswordHasher } from '../ports/password-hasher.js';
import type {
  AuthUserRepository,
  UserTransactions,
} from '../ports/user.repository.js';

export class FirstAdminAccountService {
  constructor(
    private readonly users: UserTransactions & AuthUserRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly ids: { next(): string },
    private readonly clock: { now(): Date },
  ) {}

  async createIfMissing(email: string, password: string): Promise<void> {
    const emailNormalized = email.trim().toLowerCase();
    if (await this.users.findByEmail(emailNormalized)) return;
    if (!isValidPassword(password))
      throw new InvalidRegistrationInputError(
        'Mật khẩu phải có từ 8 đến 128 ký tự',
      );
    if (isGuessablePassword(password, emailNormalized))
      throw new GuessablePasswordError();
    const administrators = await this.users.transaction(
      { emailNormalized },
      (store) => store.countActiveAdministrators(),
    );
    if (administrators > 0)
      throw new Error(
        'Đã có quản trị viên đang hoạt động, không tạo thêm tài khoản',
      );
    await this.users.create(
      createUser({
        id: this.ids.next(),
        fullName: 'Quản trị viên',
        email: emailNormalized,
        passwordHash: await this.passwordHasher.hash(password),
        now: this.clock.now(),
      }),
      { avatarUrl: null },
    );
  }
}
