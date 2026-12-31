import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { fakeUserStore } from '../../../../../test/support/fake-user-store.js';
import type { User } from '../../domain/entities/user.js';
import {
  GuessablePasswordError,
  InvalidCredentialsError,
  InvalidRefreshTokenError,
  InvalidFullNameError,
  InvalidRegistrationInputError,
  TooManyLoginAttemptsError,
} from '../../domain/errors/auth.errors.js';
import type { PasswordHasher } from '../ports/password-hasher.js';
import type {
  SessionLock,
  SessionRecord,
  SessionRepository,
  SessionStore,
} from '../ports/session.repository.js';
import type { TokenIssuer } from '../ports/token-issuer.js';
import type { AuthUserRepository } from '../ports/user.repository.js';
import type { LoginAttemptLimiter } from '../ports/login-attempt-limiter.js';
import { InvalidTwoFactorCodeError } from '../../domain/errors/two-factor.errors.js';
import type { RegisterInput } from './register.input.js';
import { AuthService } from './auth.service.js';

const sha256 = (value: string) =>
  createHash('sha256').update(value).digest('hex');

function setup() {
  const now = new Date('2026-01-01T00:00:00Z');
  const ids = { next: vi.fn(() => 'generated-id') };
  const clock = { now: vi.fn(() => now) };
  const userData = {
    id: 'user',
    fullName: 'Account Owner',
    emailNormalized: 'owner@example.com',
    passwordHash: 'password-hash',
    status: 'ACTIVE',
    role: 'CUSTOMER',
    phoneNumber: null,
    authVersion: 4,
    emailVerifiedAt: null,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  } satisfies User;
  const user = userData;
  const users = {
    findByEmail: vi
      .fn<AuthUserRepository['findByEmail']>()
      .mockResolvedValue(user),
    create: vi
      .fn<AuthUserRepository['create']>()
      .mockImplementation(async (newUser, profile) => ({
        user: newUser,
        avatarUrl: profile.avatarUrl,
        profileUpdatedAt: null,
      })),
  } satisfies AuthUserRepository;
  const passwords = {
    hash: vi
      .fn<PasswordHasher['hash']>()
      .mockResolvedValue('new-password-hash'),
    verify: vi.fn<PasswordHasher['verify']>().mockResolvedValue(true),
  } satisfies PasswordHasher;
  const result = {
    accessToken: 'access',
    refreshToken: 'new-refresh',
    tokenType: 'Bearer' as const,
    expiresIn: 900,
  };
  const tokens = {
    issue: vi.fn<TokenIssuer['issue']>().mockResolvedValue(result),
    verifyAccessToken: vi.fn(),
    verifyRefreshToken: vi
      .fn<TokenIssuer['verifyRefreshToken']>()
      .mockResolvedValue({ userId: 'user', sessionId: 'session' }),
  } satisfies TokenIssuer;
  const session = {
    id: 'session',
    userId: 'user',
    authVersion: 4,
    refreshTokenHash: sha256('old-refresh'),
    createdAt: now,
    lastUsedAt: now,
    expiresAt: new Date(now.getTime() + 60000),
    revokedAt: null,
  };
  const record: SessionRecord = {
    session,
    account: user,
    twoFactorEnabled: false,
  };
  const store = {
    ...fakeUserStore(user),
    find: vi.fn<SessionStore['find']>().mockResolvedValue(record),
    create: vi.fn<SessionStore['create']>().mockResolvedValue(undefined),
    saveSession: vi
      .fn<SessionStore['saveSession']>()
      .mockResolvedValue(undefined),
  } satisfies SessionStore;
  const transaction = vi.fn(
    <T>(_lock: SessionLock, work: (store: SessionStore) => Promise<T>) =>
      work(store),
  );
  const sessions = {
    find: vi.fn<SessionRepository['find']>().mockResolvedValue(record),
    revoke: vi.fn(),
    listActive: vi
      .fn<SessionRepository['listActive']>()
      .mockResolvedValue([session]),
    // vi.fn() loses the type parameter of a generic function.
    transaction: transaction as typeof transaction &
      SessionRepository['transaction'],
  } satisfies SessionRepository;
  const verification = {
    requestVerification: vi
      .fn<(email: string) => Promise<void>>()
      .mockResolvedValue(undefined),
  };
  const logger = { error: vi.fn() };
  const attempts = {
    hit: vi.fn<LoginAttemptLimiter['hit']>().mockResolvedValue(0),
    clear: vi.fn<LoginAttemptLimiter['clear']>().mockResolvedValue(undefined),
  } satisfies LoginAttemptLimiter;
  const twoFactor = {
    checkSignIn: vi
      .fn<(userId: string, code?: string) => Promise<void>>()
      .mockResolvedValue(undefined),
  };
  return {
    twoFactor,
    service: new AuthService(
      users,
      passwords,
      tokens,
      sessions,
      verification,
      logger,
      attempts,
      twoFactor,
      ids,
      clock,
    ),
    now,
    ids,
    clock,
    verification,
    logger,
    attempts,
    user,
    userData,
    users,
    passwords,
    tokens,
    sessions,
    store,
    record,
    session,
    result,
  };
}

describe('AuthService login attempts', () => {
  it('turns away a blocked account before looking at the password', async () => {
    const { service, attempts, users, passwords } = setup();
    attempts.hit.mockResolvedValue(420);
    await expect(
      service.login({ email: ' OWNER@example.com ', password: 'password' }),
    ).rejects.toEqual(new TooManyLoginAttemptsError(420));
    expect(attempts.hit).toHaveBeenCalledWith('owner@example.com', 20, 900_000);
    expect(users.findByEmail).not.toHaveBeenCalled();
    expect(passwords.verify).not.toHaveBeenCalled();
  });

  it('forgets the failed attempts only after the right password', async () => {
    const { service, attempts, passwords } = setup();
    passwords.verify.mockResolvedValueOnce(false);
    const input = { email: 'owner@example.com', password: 'password' };
    await expect(service.login(input)).rejects.toBeInstanceOf(
      InvalidCredentialsError,
    );
    expect(attempts.clear).not.toHaveBeenCalled();
    await service.login(input);
    expect(attempts.clear).toHaveBeenCalledWith('owner@example.com');
  });
});

describe('AuthService two-factor sign-in', () => {
  const input = { email: 'owner@example.com', password: 'password' };

  it('checks the code after the password and before opening a session', async () => {
    const { service, twoFactor, store, attempts } = setup();
    twoFactor.checkSignIn.mockRejectedValueOnce(new InvalidTwoFactorCodeError());
    await expect(
      service.login({ ...input, code: '123456' }),
    ).rejects.toBeInstanceOf(InvalidTwoFactorCodeError);
    expect(twoFactor.checkSignIn).toHaveBeenCalledWith('user', '123456');
    expect(store.create).not.toHaveBeenCalled();
    expect(attempts.clear).not.toHaveBeenCalled();
    await service.login({ ...input, code: '654321' });
    expect(store.create).toHaveBeenCalledOnce();
  });

  it('never mentions the code to someone with the wrong password', async () => {
    const { service, twoFactor, passwords } = setup();
    passwords.verify.mockResolvedValue(false);
    await expect(service.login(input)).rejects.toBeInstanceOf(
      InvalidCredentialsError,
    );
    expect(twoFactor.checkSignIn).not.toHaveBeenCalled();
  });
});

describe('AuthService session boundary', () => {
  it.each(['CUSTOMER', 'EMPLOYER', 'ADMIN'] as const)(
    'allows active %s accounts to log in without changing their role',
    async (role) => {
      const { user, users, service, result, store } = setup();
      users.findByEmail.mockResolvedValue({ ...user, role });
      await expect(
        service.login({ email: user.emailNormalized, password: 'password' }),
      ).resolves.toBe(result);
      expect(store.create).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: user.id,
          authVersion: user.authVersion,
        }),
      );
      expect(users.create).not.toHaveBeenCalled();
    },
  );

  it.each(['USER', 'EMPLOYEE', 'UNKNOWN'])(
    'rejects a legacy or unknown account role whatever the password: %s',
    async (role) => {
      const { user, users, service, passwords, store } = setup();
      users.findByEmail.mockResolvedValue({ ...user, role } as unknown as User);
      await expect(
        service.login({ email: user.emailNormalized, password: 'password' }),
      ).rejects.toBeInstanceOf(InvalidCredentialsError);
      expect(passwords.verify).toHaveBeenCalledExactlyOnceWith(
        'password',
        null,
      );
      expect(store.create).not.toHaveBeenCalled();
    },
  );

  it('spends a password check on an unknown email too, so timing does not reveal accounts', async () => {
    const { service, users, passwords, store } = setup();
    users.findByEmail.mockResolvedValue(null);
    await expect(
      service.login({ email: 'nobody@example.com', password: 'password' }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
    expect(passwords.verify).toHaveBeenCalledExactlyOnceWith('password', null);
    expect(store.create).not.toHaveBeenCalled();
  });

  it('persists only a refresh hash with the verified credential version at login', async () => {
    const { service, sessions, store, users, result, now } = setup();
    await expect(
      service.login({ email: ' OWNER@EXAMPLE.COM ', password: 'password' }),
    ).resolves.toBe(result);
    expect(users.findByEmail).toHaveBeenCalledWith('owner@example.com');
    expect(sessions.transaction.mock.calls[0][0]).toEqual({ userId: 'user' });
    const stored = store.create.mock.calls[0][0];
    expect(stored).toMatchObject({
      id: 'generated-id',
      userId: 'user',
      authVersion: 4,
      createdAt: now,
      lastUsedAt: now,
      revokedAt: null,
    });
    expect(stored.refreshTokenHash).toBe(sha256(result.refreshToken));
    expect(stored.expiresAt.getTime() - stored.createdAt.getTime()).toBe(
      604800000,
    );
    expect(JSON.stringify(stored)).not.toContain(result.refreshToken);
  });

  it.each([
    null,
    { status: 'LOCKED' as const },
    { deletedAt: new Date() },
    { authVersion: 5 },
  ])(
    'opens no session if the account changes between password verification and persistence: %j',
    async (change) => {
      const { service, store, user } = setup();
      store.findById.mockResolvedValue(change && { ...user, ...change });
      await expect(
        service.login({ email: 'owner@example.com', password: 'password' }),
      ).rejects.toBeInstanceOf(InvalidCredentialsError);
      expect(store.create).not.toHaveBeenCalled();
    },
  );

  it('never creates sessions for deleted accounts or wrong passwords', async () => {
    const { service, user, userData, users, passwords, store } = setup();
    users.findByEmail.mockResolvedValue({ ...userData, deletedAt: new Date() });
    await expect(
      service.login({ email: user.emailNormalized, password: 'password' }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
    expect(passwords.verify).toHaveBeenCalledExactlyOnceWith('password', null);
    users.findByEmail.mockResolvedValue(user);
    passwords.verify.mockResolvedValue(false);
    await expect(
      service.login({ email: user.emailNormalized, password: 'password' }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
    expect(store.create).not.toHaveBeenCalled();
  });

  it('rotates both tokens without extending the established session deadline', async () => {
    const { service, tokens, sessions, store, session, result, now } = setup();
    await expect(service.refresh('old-refresh')).resolves.toBe(result);
    expect(sessions.find).toHaveBeenCalledWith('session', 'user');
    expect(tokens.issue).toHaveBeenCalledWith(
      'user',
      'session',
      session.expiresAt,
    );
    expect(sessions.transaction.mock.calls[0][0]).toEqual({
      sessionId: 'session',
    });
    expect(store.find).toHaveBeenCalledWith('session', 'user');
    expect(store.saveSession).toHaveBeenCalledExactlyOnceWith(
      {
        ...session,
        refreshTokenHash: sha256(result.refreshToken),
        lastUsedAt: now,
      },
      session.refreshTokenHash,
    );
  });

  it('issues nothing for a session that is no longer active', async () => {
    const { service, tokens, sessions, record, session, now } = setup();
    for (const found of [
      null,
      { ...record, session: { ...session, revokedAt: now } },
      { ...record, account: { ...record.account, authVersion: 5 } },
    ]) {
      sessions.find.mockResolvedValue(found);
      await expect(service.refresh('old-refresh')).rejects.toBeInstanceOf(
        InvalidRefreshTokenError,
      );
    }
    expect(tokens.issue).not.toHaveBeenCalled();
    expect(sessions.transaction).not.toHaveBeenCalled();
  });

  it('revokes the session when an old refresh token comes back', async () => {
    const { service, store, session, now } = setup();
    await expect(service.refresh('replayed-refresh')).rejects.toBeInstanceOf(
      InvalidRefreshTokenError,
    );
    expect(store.saveSession).toHaveBeenCalledExactlyOnceWith(
      { ...session, revokedAt: now },
      session.refreshTokenHash,
    );
  });

  it('commits that revocation instead of rolling it back', async () => {
    const { service, sessions } = setup();
    await expect(service.refresh('replayed-refresh')).rejects.toThrow();
    await expect(
      sessions.transaction.mock.results[0].value,
    ).resolves.toBe(false);
  });

  it('revokes the session when the account changes during the refresh', async () => {
    const { service, store, record, session, now } = setup();
    store.find.mockResolvedValue({
      ...record,
      account: { ...record.account, status: 'LOCKED' },
    });
    await expect(service.refresh('old-refresh')).rejects.toBeInstanceOf(
      InvalidRefreshTokenError,
    );
    expect(store.saveSession).toHaveBeenCalledExactlyOnceWith(
      { ...session, revokedAt: now },
      session.refreshTokenHash,
    );
  });

  it('keeps the first revocation time of a session revoked during the refresh', async () => {
    const { service, store, record, session } = setup();
    store.find.mockResolvedValue({
      ...record,
      session: { ...session, revokedAt: new Date(0) },
    });
    await expect(service.refresh('old-refresh')).rejects.toBeInstanceOf(
      InvalidRefreshTokenError,
    );
    expect(store.saveSession).not.toHaveBeenCalled();
  });

  it('does not touch sessions when a refresh token signature is invalid', async () => {
    const { service, tokens, sessions } = setup();
    tokens.verifyRefreshToken.mockResolvedValue(null);
    await expect(service.refresh('forged-refresh')).rejects.toBeInstanceOf(
      InvalidRefreshTokenError,
    );
    expect(sessions.find).not.toHaveBeenCalled();
    expect(sessions.transaction).not.toHaveBeenCalled();
  });

  it('signs out everywhere, including a sign-in under way', async () => {
    const { service, sessions, store, user, now } = setup();
    await service.logoutAll('user');
    expect(sessions.transaction.mock.calls[0][0]).toEqual({ userId: 'user' });
    expect(store.save).toHaveBeenCalledExactlyOnceWith(
      { ...user, authVersion: 5, updatedAt: now },
      4,
    );
    expect(store.revokeCredentials).toHaveBeenCalledExactlyOnceWith(
      'user',
      now,
    );
  });

  it('never exposes refresh hashes or credential versions in session listings', async () => {
    const { service, session } = setup();
    expect(await service.listSessions('user', 'session')).toEqual([
      {
        id: 'session',
        createdAt: session.createdAt,
        lastUsedAt: session.lastUsedAt,
        expiresAt: session.expiresAt,
        current: true,
      },
    ]);
  });
});

describe('AuthService registration boundary', () => {
  const input: RegisterInput = {
    fullName: '  New Account  ',
    email: ' NEW@EXAMPLE.COM ',
    password: 'a-valid-password',
  };

  it.each(['ADMIN', 'EMPLOYER'])(
    'ignores a forged %s role and creates an unverified customer',
    async (role) => {
      const { service, users } = setup();
      users.findByEmail.mockResolvedValue(null);
      const forged = {
        ...input,
        role,
        emailVerifiedAt: new Date(),
        status: 'LOCKED',
      };
      const result = await service.register(forged);
      expect(users.create).toHaveBeenCalledWith(
        expect.objectContaining({
          role: 'CUSTOMER',
          status: 'ACTIVE',
          emailVerifiedAt: null,
          authVersion: 0,
        }),
        { avatarUrl: null },
      );
      expect(result.role).toBe('CUSTOMER');
      expect(result.isEmailVerified).toBe(false);
    },
  );

  it.each([
    { fullName: ' ' },
    { fullName: 'x'.repeat(101) },
    { email: 'invalid-email' },
    { email: `${'x'.repeat(250)}@example.com` },
    { password: 'short' },
    { password: 'x'.repeat(129) },
    { avatarUrl: 'javascript:alert(1)' },
    { avatarUrl: 'not-a-url' },
    { avatarUrl: `https://example.com/${'x'.repeat(2048)}` },
    { phoneNumber: 'invalid-number' },
    { phoneNumber: '123456' },
    { phoneNumber: '+1234567890123456' },
  ])(
    'rejects invalid registration without an HTTP validation pipe: %j',
    async (changes) => {
      const { service, users, passwords, verification } = setup();
      users.findByEmail.mockResolvedValue(null);
      await expect(
        service.register({ ...input, ...changes }),
      ).rejects.toBeInstanceOf(
        'fullName' in changes
          ? InvalidFullNameError
          : InvalidRegistrationInputError,
      );
      expect(users.create).not.toHaveBeenCalled();
      expect(passwords.hash).not.toHaveBeenCalled();
      expect(verification.requestVerification).not.toHaveBeenCalled();
    },
  );

  it.each([
    {
      changes: { fullName: ' ', email: 'invalid-email', password: 'short' },
      expected: new InvalidFullNameError(),
    },
    {
      changes: {
        email: 'invalid-email',
        password: 'short',
        phoneNumber: 'bad',
      },
      expected: new InvalidRegistrationInputError(
        'Email phải là địa chỉ email hợp lệ',
      ),
    },
    {
      changes: {
        password: 'short',
        avatarUrl: 'invalid-url',
        phoneNumber: 'bad',
      },
      expected: new InvalidRegistrationInputError(
        'Mật khẩu phải có từ 8 đến 128 ký tự',
      ),
    },
    {
      changes: { avatarUrl: 'invalid-url', phoneNumber: 'bad' },
      expected: new InvalidRegistrationInputError(
        'URL ảnh đại diện phải là URL HTTP hoặc HTTPS',
      ),
    },
  ])(
    'preserves validation priority for multiple invalid fields: $changes',
    async ({ changes, expected }) => {
      const { service, users, passwords } = setup();
      await expect(
        service.register({ ...input, ...changes }),
      ).rejects.toMatchObject({
        name: expected.name,
        code: expected.code,
        message: expected.message,
      });
      expect(users.findByEmail).not.toHaveBeenCalled();
      expect(passwords.hash).not.toHaveBeenCalled();
      expect(users.create).not.toHaveBeenCalled();
    },
  );

  it.each(['12345678', 'Password123!', 'NEW@example.com'])(
    'refuses a password that is easy to guess: %s',
    async (password) => {
      const { service, users, passwords } = setup();
      users.findByEmail.mockResolvedValue(null);
      await expect(
        service.register({ ...input, email: 'new@example.com', password }),
      ).rejects.toBeInstanceOf(GuessablePasswordError);
      expect(passwords.hash).not.toHaveBeenCalled();
      expect(users.create).not.toHaveBeenCalled();
    },
  );

  it('creates a normalized account and requests verification for non-HTTP callers', async () => {
    const { service, users, verification, now } = setup();
    users.findByEmail.mockResolvedValue(null);
    let committed = false;
    users.create.mockImplementation(async (newUser, details) => {
      await Promise.resolve();
      committed = true;
      return {
        user: newUser,
        avatarUrl: details.avatarUrl,
        profileUpdatedAt: null,
      };
    });
    verification.requestVerification.mockImplementation(async () => {
      expect(committed).toBe(true);
    });
    const profile = await service.register(input);
    expect(profile).toMatchObject({
      fullName: 'New Account',
      email: 'new@example.com',
      role: 'CUSTOMER',
    });
    expect(profile).not.toHaveProperty('passwordHash');
    expect(users.create).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'generated-id',
        emailNormalized: 'new@example.com',
        passwordHash: 'new-password-hash',
        createdAt: now,
        updatedAt: now,
      }),
      { avatarUrl: null },
    );
    expect(verification.requestVerification).toHaveBeenCalledExactlyOnceWith(
      'new@example.com',
    );
  });

  it('persists account data and avatar separately while accepting an optional phone number', async () => {
    const { service, users } = setup();
    users.findByEmail.mockResolvedValue(null);
    const result = await service.register({
      ...input,
      phoneNumber: ' +84901234567 ',
      avatarUrl: 'https://example.com/avatar.png',
    });
    const [account, profile] = users.create.mock.calls[0];
    expect(account).toMatchObject({
      role: 'CUSTOMER',
      status: 'ACTIVE',
      emailVerifiedAt: null,
      authVersion: 0,
    });
    expect(account.phoneNumber).toBe('+84901234567');
    expect(account).not.toHaveProperty('avatarUrl');
    expect(profile).toEqual({ avatarUrl: 'https://example.com/avatar.png' });
    expect(result).toMatchObject({
      phoneNumber: '+84901234567',
      avatarUrl: 'https://example.com/avatar.png',
      isEmailVerified: false,
    });
    expect(result).not.toHaveProperty('passwordHash');
    expect(result).not.toHaveProperty('authVersion');
  });

  it('keeps a committed registration successful when verification queueing fails', async () => {
    const { service, users, verification, logger } = setup();
    users.findByEmail.mockResolvedValue(null);
    verification.requestVerification.mockRejectedValue(
      new Error('private provider details'),
    );
    await expect(service.register(input)).resolves.toMatchObject({
      email: 'new@example.com',
    });
    expect(logger.error).toHaveBeenCalledExactlyOnceWith(
      'Could not queue the registration verification email',
    );
  });

  it('does not queue verification when persisting the account fails', async () => {
    const { service, users, verification } = setup();
    users.findByEmail.mockResolvedValue(null);
    const failure = new Error('storage unavailable');
    users.create.mockRejectedValue(failure);
    await expect(service.register(input)).rejects.toBe(failure);
    expect(verification.requestVerification).not.toHaveBeenCalled();
  });
});
