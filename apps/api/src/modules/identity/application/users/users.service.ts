import {
  EmptyProfileUpdateError,
  IncorrectPasswordError,
  InvalidAccountInputError,
  UserUnavailableError,
} from '../../domain/errors/users.errors.js';
import { GuessablePasswordError } from '../../domain/errors/auth.errors.js';
import type { LoginAttemptLimiter } from '../ports/login-attempt-limiter.js';
import type { PasswordHasher } from '../ports/password-hasher.js';
import type { UserProfileRepository } from '../ports/user.repository.js';
import {
  assertCredentialSnapshot,
  changeUserPassword,
  deleteUser,
  isUserActive,
  updateUserProfile,
  type User,
} from '../../domain/entities/user.js';
import {
  isValidCurrentPassword,
  isValidPassword,
} from '../../domain/policies/user-input.policy.js';
import { isValidAvatarUrl } from '../../domain/policies/profile-input.policy.js';
import { isGuessablePassword } from '../../domain/policies/password-strength.policy.js';
import { verifyCurrentPassword } from '../shared/current-password.js';
import { assertAdministratorRemains } from './administrator-guard.js';
import type { UpdateProfileInput } from './update-profile.input.js';
import {
  toUserProfileResult,
  type UserProfileResult,
} from './user-profile.result.js';

export class UsersService {
  constructor(
    private readonly userRepository: UserProfileRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly passwordAttempts: LoginAttemptLimiter,
    private readonly clock: { now(): Date },
  ) {}

  async getProfile(userId: string): Promise<UserProfileResult> {
    const profile = await this.userRepository.findProfileById(userId);

    if (!profile || !isUserActive(profile.user)) {
      throw new UserUnavailableError();
    }

    return toUserProfileResult(profile);
  }

  async updateProfile(userId: string, input: UpdateProfileInput): Promise<UserProfileResult> {
    if (
      input.fullName === undefined &&
      input.phoneNumber === undefined &&
      input.avatarUrl === undefined
    ) {
      throw new EmptyProfileUpdateError();
    }

    const { avatarUrl } = input;
    if (avatarUrl !== undefined && !isValidAvatarUrl(avatarUrl)) {
      throw new InvalidAccountInputError('URL ảnh đại diện phải là URL HTTP hoặc HTTPS');
    }

    const profile = await this.userRepository.transaction({ userId }, async (store) => {
      const user = await store.findById(userId);
      if (!user || !isUserActive(user)) throw new UserUnavailableError();
      const next = updateUserProfile(user, input, this.clock.now());
      if (next !== user) await store.save(next, user.authVersion);
      if (avatarUrl !== undefined) await store.saveAvatar(userId, avatarUrl);
      return store.findProfileById(userId);
    });
    if (!profile) throw new UserUnavailableError();

    return toUserProfileResult(profile);
  }

  async changePassword(userId: string, input: { currentPassword: string; newPassword: string }): Promise<void> {
    if (!isValidPassword(input.newPassword)) {
      throw new InvalidAccountInputError('Mật khẩu mới phải có từ 8 đến 128 ký tự');
    }
    const user = await this.verifyCurrentPassword(userId, input.currentPassword);
    if (input.currentPassword === input.newPassword) {
      throw new InvalidAccountInputError('Mật khẩu mới phải khác mật khẩu hiện tại');
    }
    if (isGuessablePassword(input.newPassword, user.emailNormalized)) {
      throw new GuessablePasswordError();
    }
    const passwordHash = await this.passwordHasher.hash(input.newPassword);
    await this.changeVerified(user, (current, now) =>
      changeUserPassword(current, passwordHash, now),
    );
  }

  async deleteAccount(userId: string, currentPassword: string): Promise<void> {
    const user = await this.verifyCurrentPassword(userId, currentPassword);
    await this.changeVerified(user, deleteUser);
  }

  private changeVerified(verified: User, apply: (user: User, now: Date) => User): Promise<void> {
    const userId = verified.id;
    return this.userRepository.transaction({ userId }, async (store) => {
      const user = await store.findById(userId);
      assertCredentialSnapshot(user, {
        expectedPasswordHash: verified.passwordHash,
        expectedAuthVersion: verified.authVersion,
      });
      const now = this.clock.now();
      const next = apply(user, now);
      await assertAdministratorRemains(store, user, next);
      await store.save(next, user.authVersion);
      await store.revokeCredentials(userId, now);
    });
  }

  private async verifyCurrentPassword(userId: string, currentPassword: string) {
    if (!isValidCurrentPassword(currentPassword)) {
      throw new IncorrectPasswordError();
    }
    const user = await this.userRepository.findById(userId);
    if (!user || !isUserActive(user)) {
      throw new UserUnavailableError();
    }
    if (
      !(await verifyCurrentPassword(
        this.passwordHasher,
        this.passwordAttempts,
        user,
        currentPassword,
      ))
    ) {
      throw new IncorrectPasswordError();
    }
    return user;
  }
}
