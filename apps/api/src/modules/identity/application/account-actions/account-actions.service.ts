import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import {
  issueAccountAction,
  type AccountAction,
} from '../../domain/entities/account-action.js';
import {
  changeUserEmail,
  changeUserPassword,
  isUserActive,
  verifyUserEmail,
  type User,
} from '../../domain/entities/user.js';
import {
  accountActionLifetimeMinutes,
  canQueueAccountAction,
  EMAIL_CHANGE_NOTICE_LIFETIME_MS,
  hasPasswordResetAttempts,
  isAccountActionAvailable,
  isAccountActionCoolingDown,
  PASSWORD_RESET_CODE_LENGTH,
  PASSWORD_RESET_CODE_PATTERN,
} from '../../domain/policies/account-action.policy.js';
import {
  isValidEmail,
  isValidPassword,
} from '../../domain/policies/user-input.policy.js';
import { isGuessablePassword } from '../../domain/policies/password-strength.policy.js';
import {
  EmailAlreadyExistsError,
  GuessablePasswordError,
} from '../../domain/errors/auth.errors.js';
import { UserUnavailableError } from '../../domain/errors/users.errors.js';
import type { AccountActionPurpose } from '../../domain/types/account-action-purpose.type.js';
import type {
  AccountActionMail,
  AccountActionRepository,
  AccountActionStore,
} from '../ports/account-action.repository.js';
import type { LoginAttemptLimiter } from '../ports/login-attempt-limiter.js';
import type { PasswordHasher } from '../ports/password-hasher.js';
import { verifyCurrentPassword } from '../shared/current-password.js';
import { randomReadableCode } from '../shared/readable-code.js';
import type { AccountActionMessageBuilder } from '../ports/account-action-message-builder.js';
import type { UserReader } from '../ports/user.repository.js';
import {
  EmailChangeTooSoonError,
  IncorrectAccountPasswordError,
  InvalidAccountActionError,
  InvalidAccountPasswordError,
  InvalidEmailChangeError,
} from '../../domain/errors/account-actions.errors.js';

export interface AccountActionsOptions {
  resetOtpSecret: string;
}

export class AccountActionsService {
  constructor(
    private readonly users: UserReader,
    private readonly passwords: PasswordHasher,
    private readonly actions: AccountActionRepository,
    private readonly options: AccountActionsOptions,
    private readonly messages: AccountActionMessageBuilder,
    private readonly passwordAttempts: LoginAttemptLimiter,
    private readonly ids: { next(): string },
    private readonly clock: { now(): Date },
  ) {
    if (Buffer.byteLength(options.resetOtpSecret.trim(), 'utf8') < 32) {
      throw new Error(
        'Password reset OTP secret must contain at least 32 bytes',
      );
    }
  }

  async requestPasswordReset(email: string): Promise<void> {
    const user = await this.users.findByEmail(this.normalizeEmail(email));
    if (!this.isAvailable(user)) return;
    await this.queue(user, 'RESET_PASSWORD', user.emailNormalized);
  }

  async requestVerification(email: string): Promise<void> {
    const user = await this.users.findByEmail(this.normalizeEmail(email));
    if (!this.isAvailable(user) || user.emailVerifiedAt !== null) return;
    await this.queue(user, 'VERIFY_EMAIL', user.emailNormalized);
  }

  async verifyEmail(token: string): Promise<void> {
    await this.consume(this.hashToken(token), 'VERIFY_EMAIL', ({ user }, store, now) =>
      store.save(verifyUserEmail(user, now), user.authVersion),
    );
  }

  async resetPassword(email: string, otp: string, newPassword: string): Promise<void> {
    if (typeof otp !== 'string' || !PASSWORD_RESET_CODE_PATTERN.test(otp)) {
      throw new InvalidAccountActionError();
    }
    if (!isValidPassword(newPassword)) {
      throw new InvalidAccountPasswordError();
    }
    const emailNormalized = this.normalizeEmail(email);
    if (isGuessablePassword(newPassword, emailNormalized)) {
      throw new GuessablePasswordError();
    }
    const challenge = await this.claimPasswordResetAttempt(emailNormalized);
    if (!challenge) throw new InvalidAccountActionError();
    const expectedHash = Buffer.from(challenge.tokenHash, 'hex');
    const suppliedHash = Buffer.from(this.hashResetOtp(challenge.id, emailNormalized, otp.toUpperCase()), 'hex');
    if (
      expectedHash.length !== suppliedHash.length ||
      !timingSafeEqual(expectedHash, suppliedHash)
    ) {
      throw new InvalidAccountActionError();
    }
    const passwordHash = await this.passwords.hash(newPassword);
    await this.consume(challenge.tokenHash, 'RESET_PASSWORD', async ({ user }, store, now) => {
      await store.save(changeUserPassword(user, passwordHash, now), user.authVersion);
      await store.revokeCredentials(user.id, now);
    });
  }

  async requestEmailChange(userId: string, newEmail: string, currentPassword: string): Promise<void> {
    const user = await this.users.findById(userId);
    if (!this.isAvailable(user)) throw new UserUnavailableError();
    if (
      !(await verifyCurrentPassword(
        this.passwords,
        this.passwordAttempts,
        user,
        currentPassword,
      ))
    ) {
      throw new IncorrectAccountPasswordError();
    }

    const emailNormalized = typeof newEmail === 'string' ? this.normalizeEmail(newEmail) : '';
    if (
      !isValidEmail(emailNormalized) ||
      emailNormalized === user.emailNormalized
    ) {
      throw new InvalidEmailChangeError();
    }
    if (!(await this.queue(user, 'CHANGE_EMAIL', emailNormalized))) {
      throw new EmailChangeTooSoonError();
    }
  }

  async confirmEmailChange(token: string): Promise<void> {
    await this.consume(
      this.hashToken(token),
      'CHANGE_EMAIL',
      async ({ user, emailNormalized }, store, now) => {
        if (await store.isEmailTaken(emailNormalized)) {
          throw new EmailAlreadyExistsError();
        }
        await store.save(changeUserEmail(user, emailNormalized, now), user.authVersion);
        await store.revokeCredentials(user.id, now);
      },
    );
  }

  private async queue(user: User, purpose: AccountActionPurpose, emailNormalized: string): Promise<boolean> {
    const id = this.ids.next();
    const token =
      purpose === 'RESET_PASSWORD'
        ? randomReadableCode(PASSWORD_RESET_CODE_LENGTH)
        : randomBytes(32).toString('base64url');
    const now = this.clock.now();
    const action = issueAccountAction(user, {
      id,
      purpose,
      tokenHash:
        purpose === 'RESET_PASSWORD'
          ? this.hashResetOtp(id, emailNormalized, token)
          : this.hashToken(token),
      emailNormalized,
      now,
    });
    const mails: AccountActionMail[] = [
      {
        id: this.ids.next(),
        to: emailNormalized,
        ...this.messages.build({
          purpose,
          token,
          expiresInMinutes: accountActionLifetimeMinutes(purpose),
        }),
        expiresAt: action.expiresAt,
      },
    ];
    if (purpose === 'CHANGE_EMAIL') {
      mails.push({
        id: this.ids.next(),
        to: user.emailNormalized,
        ...this.messages.emailChangeNotice(),
        expiresAt: new Date(now.getTime() + EMAIL_CHANGE_NOTICE_LIFETIME_MS),
      });
    }

    return this.actions.transaction({ userId: user.id }, async (store) => {
      if (!canQueueAccountAction(await store.findById(user.id), purpose, user)) {
        return false;
      }
      if (purpose === 'CHANGE_EMAIL' && (await store.isEmailTaken(emailNormalized))) {
        throw new EmailAlreadyExistsError();
      }
      if (isAccountActionCoolingDown(await store.findLatest(user.id, purpose), now)) {
        return false;
      }
      await store.retire(user.id, purpose, now);
      await store.create(action, mails);
      return true;
    });
  }

  /** Commits the attempt before the code is compared, so a wrong guess stays counted. */
  private async claimPasswordResetAttempt(emailNormalized: string): Promise<AccountAction | null> {
    const now = this.clock.now();
    return this.actions.transaction({ emailNormalized }, async (store) => {
      const user = await store.findByEmail(emailNormalized);
      const action = user && (await store.findLatest(user.id, 'RESET_PASSWORD'));
      if (
        !isAccountActionAvailable(action, 'RESET_PASSWORD', now) ||
        !hasPasswordResetAttempts(action.attempts)
      ) {
        return null;
      }
      await store.recordAttempt(action);
      return action;
    });
  }

  private async consume(
    tokenHash: string,
    purpose: AccountActionPurpose,
    apply: (action: AccountAction, store: AccountActionStore, now: Date) => Promise<void>,
  ): Promise<void> {
    const now = this.clock.now();
    await this.actions.transaction({ tokenHash }, async (store) => {
      const action = await store.findByTokenHash(tokenHash);
      if (!isAccountActionAvailable(action, purpose, now)) {
        throw new InvalidAccountActionError();
      }
      await store.consume(action.id, now);
      await apply(action, store, now);
    });
  }

  private hashResetOtp(id: string, email: string, otp: string): string {
    return createHmac('sha256', this.options.resetOtpSecret)
      .update(
        JSON.stringify(['marketplace:password-reset:otp:v1', id, email, otp]),
      )
      .digest('hex');
  }

  private hashToken(token: string): string {
    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
      throw new InvalidAccountActionError();
    }
    return createHash('sha256').update(token).digest('hex');
  }

  private isAvailable(user: User | null): user is User {
    return user !== null && isUserActive(user);
  }

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }
}
