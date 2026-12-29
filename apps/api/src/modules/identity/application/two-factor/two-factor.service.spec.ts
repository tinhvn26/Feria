import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import type { User } from '../../domain/entities/user.js';
import {
  IncorrectPasswordError,
  UserUnavailableError,
} from '../../domain/errors/users.errors.js';
import {
  InvalidTwoFactorCodeError,
  TooManyTwoFactorAttemptsError,
  TwoFactorAlreadyEnabledError,
  TwoFactorCodeRequiredError,
  TwoFactorNotAvailableError,
  TwoFactorNotSetUpError,
} from '../../domain/errors/two-factor.errors.js';
import { toBase32, totpCode } from '../../domain/policies/totp.policy.js';
import type { LoginAttemptLimiter } from '../ports/login-attempt-limiter.js';
import type { PasswordHasher } from '../ports/password-hasher.js';
import type {
  TwoFactor,
  TwoFactorRepository,
} from '../ports/two-factor.repository.js';
import { TwoFactorService } from './two-factor.service.js';

const now = new Date('2026-12-26T00:00:00Z');
const step = Math.floor(now.getTime() / 30_000);
const secret = Buffer.from('12345678901234567890');
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

function setup(stored: TwoFactor | null, role: User['role'] = 'ADMIN') {
  const user: User = {
    id: 'admin',
    fullName: 'Admin',
    emailNormalized: 'admin@example.com',
    passwordHash: 'hash',
    phoneNumber: null,
    status: 'ACTIVE',
    role,
    emailVerifiedAt: null,
    authVersion: 1,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  const users = {
    findById: vi.fn(async (): Promise<User | null> => user),
    findByEmail: vi.fn(async (): Promise<User | null> => user),
  };
  const passwords = {
    hash: vi.fn(),
    verify: vi.fn<PasswordHasher['verify']>().mockResolvedValue(true),
  } satisfies PasswordHasher;
  const attempts = {
    hit: vi.fn<LoginAttemptLimiter['hit']>().mockResolvedValue(0),
    clear: vi.fn<LoginAttemptLimiter['clear']>().mockResolvedValue(undefined),
  } satisfies LoginAttemptLimiter;
  const repository = {
    find: vi.fn<TwoFactorRepository['find']>().mockResolvedValue(stored),
    savePending: vi.fn<TwoFactorRepository['savePending']>().mockResolvedValue(true),
    enable: vi.fn<TwoFactorRepository['enable']>().mockResolvedValue(true),
    useStep: vi.fn<TwoFactorRepository['useStep']>().mockResolvedValue(true),
    useRecoveryCode: vi.fn<TwoFactorRepository['useRecoveryCode']>().mockResolvedValue(true),
    remove: vi.fn<TwoFactorRepository['remove']>().mockResolvedValue(true),
  } satisfies TwoFactorRepository;
  const cipher = {
    seal: vi.fn((value: Buffer) => `sealed:${value.toString('hex')}`),
    open: vi.fn((sealed: string): Buffer | null =>
      sealed === 'unreadable' ? null : Buffer.from(sealed.slice(7), 'hex'),
    ),
  };
  return {
    user,
    users,
    passwords,
    attempts,
    repository,
    cipher,
    service: new TwoFactorService(users, passwords, attempts, repository, cipher, { requiredForAdmins: true }, { now: () => now }),
  };
}

const sealedSecret = `sealed:${secret.toString('hex')}`;
const pending: TwoFactor = { sealedSecret, enabledAt: null, recoveryCodesLeft: 0 };
const enabled: TwoFactor = { sealedSecret, enabledAt: now, recoveryCodesLeft: 10 };

describe('TwoFactorService status', () => {
  it.each([
    ['ADMIN', null, { enabled: false, setupRequired: true, recoveryCodesLeft: 0 }],
    ['ADMIN', pending, { enabled: false, setupRequired: true, recoveryCodesLeft: 0 }],
    ['ADMIN', enabled, { enabled: true, setupRequired: false, recoveryCodesLeft: 10 }],
    ['CUSTOMER', null, { enabled: false, setupRequired: false, recoveryCodesLeft: 0 }],
  ] as const)('of a %s', async (role, stored, expected) => {
    const { service } = setup(stored, role);
    expect(await service.status('admin')).toEqual(expected);
  });
});

describe('TwoFactorService setup', () => {
  it('needs the password, then hands out a fresh secret and stores it sealed', async () => {
    const { service, repository, passwords } = setup(null);
    const first = await service.begin('admin', 'password');
    const second = await service.begin('admin', 'password');
    expect(first.secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(second.secret).not.toBe(first.secret);
    expect(first.uri).toContain(`secret=${first.secret}`);
    const [userId, sealed] = repository.savePending.mock.calls[0];
    expect(userId).toBe('admin');
    expect(toBase32(Buffer.from(sealed.slice(7), 'hex'))).toBe(first.secret);

    passwords.verify.mockResolvedValue(false);
    await expect(service.begin('admin', 'wrong')).rejects.toBeInstanceOf(IncorrectPasswordError);
    expect(repository.savePending).toHaveBeenCalledTimes(2);
  });

  it('is for administrators', async () => {
    const { service, repository } = setup(null, 'CUSTOMER');
    await expect(service.begin('admin', 'password')).rejects.toBeInstanceOf(TwoFactorNotAvailableError);
    expect(repository.savePending).not.toHaveBeenCalled();
  });

  it('never replaces the secret of an account that already uses it', async () => {
    const { service, repository } = setup(enabled);
    repository.savePending.mockResolvedValue(false);
    await expect(service.begin('admin', 'password')).rejects.toBeInstanceOf(TwoFactorAlreadyEnabledError);
  });

  it('turns on with a first code, burns that code and shows ten recovery codes once', async () => {
    const { service, repository } = setup(pending);
    const codes = await service.enable('admin', 'session', totpCode(secret, step));
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    for (const code of codes) expect(code).toMatch(/^(?:[2-9A-HJKMNP-Z]{4}-){3}[2-9A-HJKMNP-Z]{4}$/);
    expect(repository.enable).toHaveBeenCalledWith({
      userId: 'admin',
      sessionId: 'session',
      sealedSecret,
      step,
      recoveryCodeHashes: codes.map((code) => sha256(code.replaceAll('-', ''))),
      now,
    });
  });

  it('stays off after a wrong code, without a setup, or when something changed meanwhile', async () => {
    const { service, repository } = setup(pending);
    await expect(service.enable('admin', 'session', '000000')).rejects.toBeInstanceOf(InvalidTwoFactorCodeError);
    expect(repository.enable).not.toHaveBeenCalled();
    repository.enable.mockResolvedValue(false);
    await expect(service.enable('admin', 'session', totpCode(secret, step))).rejects.toBeInstanceOf(TwoFactorNotSetUpError);
    repository.find.mockResolvedValue(null);
    await expect(service.enable('admin', 'session', '000000')).rejects.toBeInstanceOf(TwoFactorNotSetUpError);
    repository.find.mockResolvedValue(enabled);
    await expect(service.enable('admin', 'session', '000000')).rejects.toBeInstanceOf(TwoFactorAlreadyEnabledError);
  });
});

describe('TwoFactorService at sign-in', () => {
  it.each([null, pending])('asks for nothing while two-factor sign-in is off', async (stored) => {
    const { service, attempts } = setup(stored);
    await expect(service.checkSignIn('admin', undefined)).resolves.toBeUndefined();
    expect(attempts.hit).not.toHaveBeenCalled();
  });

  it.each([undefined, '', '  '])('asks for the code when it is %j, without counting a try', async (code) => {
    const { service, attempts } = setup(enabled);
    await expect(service.checkSignIn('admin', code)).rejects.toBeInstanceOf(TwoFactorCodeRequiredError);
    expect(attempts.hit).not.toHaveBeenCalled();
  });

  it('accepts a code, typed with the space the app shows, only once', async () => {
    const { service, repository, attempts } = setup(enabled);
    const code = totpCode(secret, step);
    await service.checkSignIn('admin', ` ${code.slice(0, 3)} ${code.slice(3)} `);
    expect(repository.useStep).toHaveBeenCalledWith('admin', step);
    expect(attempts.clear).toHaveBeenCalledWith('admin:two-factor');

    attempts.clear.mockClear();
    repository.useStep.mockResolvedValue(false);
    await expect(service.checkSignIn('admin', code)).rejects.toBeInstanceOf(InvalidTwoFactorCodeError);
    expect(attempts.clear).not.toHaveBeenCalled();
  });

  it('stops guessing after five wrong codes an hour', async () => {
    const { service, attempts, repository } = setup(enabled);
    await expect(service.checkSignIn('admin', '000000')).rejects.toBeInstanceOf(InvalidTwoFactorCodeError);
    expect(attempts.hit).toHaveBeenCalledWith('admin:two-factor', 5, 60 * 60_000);
    attempts.hit.mockResolvedValue(1200);
    await expect(service.checkSignIn('admin', totpCode(secret, step))).rejects.toMatchObject({
      constructor: TooManyTwoFactorAttemptsError,
      retryAfterSeconds: 1200,
    });
    expect(repository.useStep).not.toHaveBeenCalled();
  });

  it('takes a recovery code in any case and spacing, even while codes are blocked', async () => {
    const { service, repository, attempts } = setup(enabled);
    attempts.hit.mockResolvedValue(1200);
    await service.checkSignIn('admin', ' k7qm-4txp k7qm-4txp ');
    expect(repository.useRecoveryCode).toHaveBeenCalledWith('admin', sha256('K7QM4TXPK7QM4TXP'));
    repository.useRecoveryCode.mockResolvedValue(false);
    await expect(service.checkSignIn('admin', 'K7QM-4TXP-K7QM-4TXP')).rejects.toBeInstanceOf(InvalidTwoFactorCodeError);
  });

  it('refuses app codes, not recovery codes, when the stored secret cannot be read', async () => {
    const { service } = setup({ ...enabled, sealedSecret: 'unreadable' });
    await expect(service.checkSignIn('admin', totpCode(secret, step))).rejects.toBeInstanceOf(InvalidTwoFactorCodeError);
    await expect(service.checkSignIn('admin', 'K7QM-4TXP-K7QM-4TXP')).resolves.toBeUndefined();
  });
});

describe('TwoFactorService removal', () => {
  it('needs both the password and a code', async () => {
    const { service, repository, passwords } = setup(enabled);
    await expect(service.disable('admin', 'password', '000000')).rejects.toBeInstanceOf(InvalidTwoFactorCodeError);
    passwords.verify.mockResolvedValue(false);
    await expect(service.disable('admin', 'wrong', totpCode(secret, step))).rejects.toBeInstanceOf(IncorrectPasswordError);
    expect(repository.useStep).not.toHaveBeenCalled();
    expect(repository.remove).not.toHaveBeenCalled();
    passwords.verify.mockResolvedValue(true);
    await service.disable('admin', 'password', totpCode(secret, step));
    expect(repository.remove).toHaveBeenCalledWith('admin');
  });

  it('refuses an account that never turned it on', async () => {
    const { service, repository } = setup(pending);
    await expect(service.disable('admin', 'password', totpCode(secret, step))).rejects.toBeInstanceOf(TwoFactorNotSetUpError);
    expect(repository.remove).not.toHaveBeenCalled();
  });

  it('is unavailable to an account that is gone', async () => {
    const { service, users } = setup(enabled);
    users.findById.mockResolvedValue(null);
    await expect(service.disable('admin', 'password', '000000')).rejects.toBeInstanceOf(UserUnavailableError);
    await expect(service.status('admin')).rejects.toBeInstanceOf(UserUnavailableError);
  });
});
