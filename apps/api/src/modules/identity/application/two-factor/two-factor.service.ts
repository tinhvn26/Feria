import { createHash, randomBytes } from 'node:crypto';
import {
  enableTwoFactor,
  spendRecoveryCode,
  spendTotpStep,
  startTwoFactorSetup,
  type TwoFactor,
} from '../../domain/entities/two-factor.js';
import {
  isUserActive,
  renewUserCredentials,
  type User,
} from '../../domain/entities/user.js';
import {
  InvalidTwoFactorCodeError,
  TooManyTwoFactorAttemptsError,
  TwoFactorAlreadyEnabledError,
  TwoFactorCodeRequiredError,
  TwoFactorNotAvailableError,
  TwoFactorNotSetUpError,
} from '../../domain/errors/two-factor.errors.js';
import {
  IncorrectPasswordError,
  UserUnavailableError,
} from '../../domain/errors/users.errors.js';
import {
  findTotpStep,
  toBase32,
  totpSetupUri,
} from '../../domain/policies/totp.policy.js';
import { mustSetUpTwoFactor } from '../../domain/policies/two-factor.policy.js';
import type { LoginAttemptLimiter } from '../ports/login-attempt-limiter.js';
import type { PasswordHasher } from '../ports/password-hasher.js';
import type { SecretCipher } from '../ports/secret-cipher.js';
import type { TwoFactorRepository } from '../ports/two-factor.repository.js';
import type { UserReader } from '../ports/user.repository.js';
import { verifyCurrentPassword } from '../shared/current-password.js';
import { randomReadableCode } from '../shared/readable-code.js';

const RECOVERY_CODES = 10;
const CODE_ATTEMPTS = 5;
const CODE_WINDOW_MS = 60 * 60_000;

export interface TwoFactorStatus {
  enabled: boolean;
  setupRequired: boolean;
  recoveryCodesLeft: number;
}

export class TwoFactorService {
  constructor(
    private readonly users: UserReader,
    private readonly passwords: PasswordHasher,
    private readonly attempts: LoginAttemptLimiter,
    private readonly twoFactors: TwoFactorRepository,
    private readonly cipher: SecretCipher,
    private readonly options: { requiredForAdmins: boolean },
    private readonly clock: { now(): Date },
  ) {}

  async status(userId: string): Promise<TwoFactorStatus> {
    const user = await this.activeUser(userId);
    const twoFactor = await this.twoFactors.find(userId);
    const enabled = Boolean(twoFactor?.enabledAt);
    return {
      enabled,
      setupRequired: mustSetUpTwoFactor(
        { role: user.role, twoFactorEnabled: enabled },
        this.options.requiredForAdmins,
      ),
      recoveryCodesLeft: twoFactor?.recoveryCodeHashes.length ?? 0,
    };
  }

  async begin(userId: string, currentPassword: string): Promise<{ secret: string; uri: string }> {
    const user = await this.activeUser(userId);
    if (user.role !== 'ADMIN') throw new TwoFactorNotAvailableError();
    await this.assertPassword(user, currentPassword);
    const secret = randomBytes(20);
    const sealedSecret = this.cipher.seal(secret, userId);
    await this.twoFactors.transaction({ userId }, async (store) => {
      const current = await store.find(userId);
      await store.saveTwoFactor(startTwoFactorSetup(current, userId, sealedSecret));
    });
    return {
      secret: toBase32(secret),
      uri: totpSetupUri(secret, user.emailNormalized),
    };
  }

  async enable(userId: string, sessionId: string, code: string): Promise<string[]> {
    const now = this.clock.now();
    const codes = Array.from({ length: RECOVERY_CODES }, () => randomReadableCode(16));
    await this.twoFactors.transaction({ userId }, async (store) => {
      const pending = await store.find(userId);
      if (!pending) throw new TwoFactorNotSetUpError();
      if (pending.enabledAt) throw new TwoFactorAlreadyEnabledError();
      const step = this.findStep(pending, normalizeCode(code));
      const user = await store.findById(userId);
      if (!user || !isUserActive(user)) throw new TwoFactorNotSetUpError();

      const recoveryCodeHashes = codes.map(hashRecoveryCode);
      await store.saveTwoFactor(enableTwoFactor(pending, { step, recoveryCodeHashes, now }));
      const renewed = renewUserCredentials(user, now);
      await store.save(renewed, user.authVersion);
      await store.retainSession({
        sessionId,
        userId,
        expectedAuthVersion: user.authVersion,
        nextAuthVersion: renewed.authVersion,
        now,
      });
      await store.revokeCredentials(userId, now, sessionId);
    });
    return codes.map((value) => value.match(/.{4}/g)!.join('-'));
  }

  async disable(userId: string, currentPassword: string, code: string): Promise<void> {
    const user = await this.activeUser(userId);
    await this.assertPassword(user, currentPassword);
    const twoFactor = await this.twoFactors.find(userId);
    if (!twoFactor?.enabledAt) throw new TwoFactorNotSetUpError();
    await this.spendCode(userId, code);
    await this.twoFactors.remove(userId);
  }

  async checkSignIn(userId: string, code: string | undefined): Promise<void> {
    const twoFactor = await this.twoFactors.find(userId);
    if (!twoFactor?.enabledAt) return;
    if (!code?.trim()) throw new TwoFactorCodeRequiredError();
    await this.spendCode(userId, code);
  }

  private async spendCode(userId: string, input: string): Promise<void> {
    const code = normalizeCode(input);
    if (!/^[0-9]{6}$/.test(code)) {
      const hash = hashRecoveryCode(code);
      return this.spend(userId, (twoFactor) => spendRecoveryCode(twoFactor, hash));
    }
    const account = `${userId}:two-factor`;
    const waitSeconds = await this.attempts.hit(account, CODE_ATTEMPTS, CODE_WINDOW_MS);
    if (waitSeconds > 0) throw new TooManyTwoFactorAttemptsError(waitSeconds);
    await this.spend(userId, (twoFactor) =>
      spendTotpStep(twoFactor, this.findStep(twoFactor, code)),
    );
    await this.attempts.clear(account);
  }

  private spend(userId: string, apply: (twoFactor: TwoFactor) => TwoFactor): Promise<void> {
    return this.twoFactors.transaction({ userId }, async (store) => {
      const current = await store.find(userId);
      if (!current?.enabledAt) throw new InvalidTwoFactorCodeError();
      await store.saveTwoFactor(apply(current));
    });
  }

  private findStep(twoFactor: TwoFactor, code: string): number {
    const secret = this.cipher.open(twoFactor.sealedSecret, twoFactor.userId);
    const step = secret && findTotpStep(secret, code, this.clock.now());
    if (step === null) throw new InvalidTwoFactorCodeError();
    return step;
  }

  private async activeUser(userId: string): Promise<User> {
    const user = await this.users.findById(userId);
    if (!user || !isUserActive(user)) throw new UserUnavailableError();
    return user;
  }

  private async assertPassword(user: User, currentPassword: string): Promise<void> {
    if (!(await verifyCurrentPassword(this.passwords, this.attempts, user, currentPassword))) {
      throw new IncorrectPasswordError();
    }
  }
}

function normalizeCode(code: string): string {
  return code.replace(/[\s-]/g, '').toUpperCase();
}

function hashRecoveryCode(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}
