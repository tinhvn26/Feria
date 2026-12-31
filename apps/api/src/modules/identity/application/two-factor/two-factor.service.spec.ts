import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { fakeUserStore } from '../../../../../test/support/fake-user-store.js';
import type { TwoFactor } from '../../domain/entities/two-factor.js';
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
  TwoFactorRepository,
  TwoFactorStore,
} from '../ports/two-factor.repository.js';
import type { UserLock } from '../ports/user.repository.js';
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
  const users = fakeUserStore(user);
  const passwords = {
    hash: vi.fn(),
    verify: vi.fn<PasswordHasher['verify']>().mockResolvedValue(true),
  } satisfies PasswordHasher;
  const attempts = {
    hit: vi.fn<LoginAttemptLimiter['hit']>().mockResolvedValue(0),
    clear: vi.fn<LoginAttemptLimiter['clear']>().mockResolvedValue(undefined),
  } satisfies LoginAttemptLimiter;
  let current = stored;
  const store = {
    ...users,
    find: vi.fn<TwoFactorStore['find']>(async () => current),
    saveTwoFactor: vi.fn<TwoFactorStore['saveTwoFactor']>(async (next) => {
      current = next;
    }),
  } satisfies TwoFactorStore;
  const transaction = vi.fn(<T>(_lock: UserLock, work: (store: TwoFactorStore) => Promise<T>) => work(store));
  const repository = {
    find: vi.fn<TwoFactorRepository['find']>(async () => current),
    remove: vi.fn<TwoFactorRepository['remove']>().mockResolvedValue(true),
    // vi.fn() loses the type parameter of a generic function.
    transaction: transaction as typeof transaction & TwoFactorRepository['transaction'],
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
    store,
    cipher,
    service: new TwoFactorService(users, passwords, attempts, repository, cipher, { requiredForAdmins: true }, { now: () => now }),
  };
}

const sealedSecret = `sealed:${secret.toString('hex')}`;
const recoveryCode = 'K7QM-4TXP-K7QM-4TXP';
const recoveryHash = sha256('K7QM4TXPK7QM4TXP');
const pending: TwoFactor = { userId: 'admin', sealedSecret, enabledAt: null, lastUsedStep: 0, recoveryCodeHashes: [] };
const enabled: TwoFactor = { ...pending, enabledAt: now, lastUsedStep: step - 10, recoveryCodeHashes: [recoveryHash, 'other'] };

describe('TwoFactorService status', () => {
  it.each([
    ['ADMIN', null, { enabled: false, setupRequired: true, recoveryCodesLeft: 0 }],
    ['ADMIN', pending, { enabled: false, setupRequired: true, recoveryCodesLeft: 0 }],
    ['ADMIN', enabled, { enabled: true, setupRequired: false, recoveryCodesLeft: 2 }],
    ['CUSTOMER', null, { enabled: false, setupRequired: false, recoveryCodesLeft: 0 }],
  ] as const)('of a %s', async (role, stored, expected) => {
    const { service } = setup(stored, role);
    expect(await service.status('admin')).toEqual(expected);
  });
});

describe('TwoFactorService setup', () => {
  it('needs the password, then hands out a fresh secret and stores it sealed', async () => {
    const { service, repository, store, passwords } = setup(null);
    const first = await service.begin('admin', 'password');
    const second = await service.begin('admin', 'password');
    expect(first.secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(second.secret).not.toBe(first.secret);
    expect(first.uri).toContain(`secret=${first.secret}`);
    expect(repository.transaction.mock.calls[0][0]).toEqual({ userId: 'admin' });
    const [saved] = store.saveTwoFactor.mock.calls[0];
    expect(saved).toEqual({ ...pending, sealedSecret: saved.sealedSecret });
    expect(toBase32(Buffer.from(saved.sealedSecret.slice(7), 'hex'))).toBe(first.secret);

    passwords.verify.mockResolvedValue(false);
    await expect(service.begin('admin', 'wrong')).rejects.toBeInstanceOf(IncorrectPasswordError);
    expect(store.saveTwoFactor).toHaveBeenCalledTimes(2);
  });

  it('is for administrators', async () => {
    const { service, repository } = setup(null, 'CUSTOMER');
    await expect(service.begin('admin', 'password')).rejects.toBeInstanceOf(TwoFactorNotAvailableError);
    expect(repository.transaction).not.toHaveBeenCalled();
  });

  it('never replaces the secret of an account that already uses it', async () => {
    const { service, store } = setup(enabled);
    await expect(service.begin('admin', 'password')).rejects.toBeInstanceOf(TwoFactorAlreadyEnabledError);
    expect(store.saveTwoFactor).not.toHaveBeenCalled();
  });

  it('turns on with a first code, burns that code and shows ten recovery codes once', async () => {
    const { service, repository, store } = setup(pending);
    const codes = await service.enable('admin', 'session', totpCode(secret, step));
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    for (const code of codes) expect(code).toMatch(/^(?:[2-9A-HJKMNP-Z]{4}-){3}[2-9A-HJKMNP-Z]{4}$/);
    expect(repository.transaction.mock.calls[0][0]).toEqual({ userId: 'admin' });
    expect(store.saveTwoFactor).toHaveBeenCalledExactlyOnceWith({
      ...pending,
      enabledAt: now,
      lastUsedStep: step,
      recoveryCodeHashes: codes.map((code) => sha256(code.replaceAll('-', ''))),
    });
  });

  it('signs out every other session and any sign-in under way when it turns on', async () => {
    const { service, store, user } = setup(pending);
    await service.enable('admin', 'session', totpCode(secret, step));
    expect(store.save).toHaveBeenCalledExactlyOnceWith({ ...user, authVersion: 2, updatedAt: now }, 1);
    expect(store.retainSession).toHaveBeenCalledExactlyOnceWith({
      sessionId: 'session',
      userId: 'admin',
      expectedAuthVersion: 1,
      nextAuthVersion: 2,
      now,
    });
    expect(store.revokeCredentials).toHaveBeenCalledExactlyOnceWith('admin', now, 'session');
  });

  it.each([
    ['the code is wrong', pending, '000000', InvalidTwoFactorCodeError],
    ['nothing was set up', null, '000000', TwoFactorNotSetUpError],
    ['it is already on', enabled, '000000', TwoFactorAlreadyEnabledError],
  ])('changes nothing when %s', async (_name, stored, code, expected) => {
    const { service, store } = setup(stored);
    await expect(service.enable('admin', 'session', code)).rejects.toBeInstanceOf(expected);
    expect(store.saveTwoFactor).not.toHaveBeenCalled();
    expect(store.save).not.toHaveBeenCalled();
  });

  it.each([null, { status: 'LOCKED' as const }])('stays off when the account is %j', async (change) => {
    const { service, store, users, user } = setup(pending);
    users.findById.mockResolvedValue(change && { ...user, ...change });
    await expect(service.enable('admin', 'session', totpCode(secret, step))).rejects.toBeInstanceOf(TwoFactorNotSetUpError);
    expect(store.saveTwoFactor).not.toHaveBeenCalled();
    expect(store.save).not.toHaveBeenCalled();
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
    const { service, repository, store, attempts } = setup(enabled);
    const code = totpCode(secret, step);
    await service.checkSignIn('admin', ` ${code.slice(0, 3)} ${code.slice(3)} `);
    expect(repository.transaction.mock.calls[0][0]).toEqual({ userId: 'admin' });
    expect(store.saveTwoFactor).toHaveBeenCalledExactlyOnceWith({ ...enabled, lastUsedStep: step });
    expect(attempts.clear).toHaveBeenCalledWith('admin:two-factor');

    attempts.clear.mockClear();
    await expect(service.checkSignIn('admin', code)).rejects.toBeInstanceOf(InvalidTwoFactorCodeError);
    expect(attempts.clear).not.toHaveBeenCalled();
  });

  it('stops guessing after five wrong codes an hour', async () => {
    const { service, attempts, store } = setup(enabled);
    await expect(service.checkSignIn('admin', '000000')).rejects.toBeInstanceOf(InvalidTwoFactorCodeError);
    expect(attempts.hit).toHaveBeenCalledWith('admin:two-factor', 5, 60 * 60_000);
    attempts.hit.mockResolvedValue(1200);
    await expect(service.checkSignIn('admin', totpCode(secret, step))).rejects.toMatchObject({
      constructor: TooManyTwoFactorAttemptsError,
      retryAfterSeconds: 1200,
    });
    expect(store.saveTwoFactor).not.toHaveBeenCalled();
  });

  it('takes a recovery code in any case and spacing, even while codes are blocked', async () => {
    const { service, store, attempts } = setup(enabled);
    attempts.hit.mockResolvedValue(1200);
    await service.checkSignIn('admin', ' k7qm-4txp k7qm-4txp ');
    expect(store.saveTwoFactor).toHaveBeenCalledExactlyOnceWith({ ...enabled, recoveryCodeHashes: ['other'] });
    await expect(service.checkSignIn('admin', recoveryCode)).rejects.toBeInstanceOf(InvalidTwoFactorCodeError);
  });

  it('refuses app codes, not recovery codes, when the stored secret cannot be read', async () => {
    const { service } = setup({ ...enabled, sealedSecret: 'unreadable' });
    await expect(service.checkSignIn('admin', totpCode(secret, step))).rejects.toBeInstanceOf(InvalidTwoFactorCodeError);
    await expect(service.checkSignIn('admin', recoveryCode)).resolves.toBeUndefined();
  });
});

describe('TwoFactorService when it is turned off during a sign-in', () => {
  it.each([null, pending])('refuses the code it can no longer check', async (found) => {
    const { service, store } = setup(enabled);
    store.find.mockResolvedValue(found);
    await expect(service.checkSignIn('admin', totpCode(secret, step))).rejects.toBeInstanceOf(InvalidTwoFactorCodeError);
    expect(store.saveTwoFactor).not.toHaveBeenCalled();
  });
});

describe('TwoFactorService removal', () => {
  it('needs both the password and a code', async () => {
    const { service, repository, store, passwords } = setup(enabled);
    await expect(service.disable('admin', 'password', '000000')).rejects.toBeInstanceOf(InvalidTwoFactorCodeError);
    passwords.verify.mockResolvedValue(false);
    await expect(service.disable('admin', 'wrong', totpCode(secret, step))).rejects.toBeInstanceOf(IncorrectPasswordError);
    expect(store.saveTwoFactor).not.toHaveBeenCalled();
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
