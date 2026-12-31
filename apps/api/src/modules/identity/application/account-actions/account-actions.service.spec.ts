import { createHash, createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { fakeUserStore } from '../../../../../test/support/fake-user-store.js';
import {
  issueAccountAction,
  type AccountAction,
} from '../../domain/entities/account-action.js';
import type { User } from '../../domain/entities/user.js';
import {
  EmailAlreadyExistsError,
  GuessablePasswordError,
} from '../../domain/errors/auth.errors.js';
import { TooManyPasswordAttemptsError } from '../../domain/errors/users.errors.js';
import type { AccountActionMessageBuilder } from '../ports/account-action-message-builder.js';
import type {
  AccountActionLock,
  AccountActionStore,
} from '../ports/account-action.repository.js';
import type { LoginAttemptLimiter } from '../ports/login-attempt-limiter.js';
import {
  EmailChangeTooSoonError,
  IncorrectAccountPasswordError,
  InvalidAccountActionError,
  InvalidAccountPasswordError,
  InvalidEmailChangeError,
} from '../../domain/errors/account-actions.errors.js';
import { AccountActionsService } from './account-actions.service.js';

const resetOtpSecret = 'test-reset-otp-secret-at-least-32-bytes';
const otp = 'K7QM4TXP';

const linkToken = 'a'.repeat(43);
const linkHash = createHash('sha256').update(linkToken).digest('hex');
const now = new Date('2026-10-08T10:00:00.000Z');
const minutes = (count: number) => new Date(now.getTime() + count * 60_000);

function otpHash(email = 'user@example.com', id = 'action-1') {
  return createHmac('sha256', resetOtpSecret)
    .update(
      JSON.stringify(['marketplace:password-reset:otp:v1', id, email, otp]),
    )
    .digest('hex');
}

function fixture(overrides: Partial<User> = {}) {
  const user: User = {
    id: 'user-1',
    fullName: 'A User',
    emailNormalized: 'user@example.com',
    passwordHash: 'existing-hash',
    phoneNumber: null,
    status: 'ACTIVE',
    role: 'CUSTOMER',
    emailVerifiedAt: null,
    authVersion: 3,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    ...overrides,
  };
  const users = fakeUserStore(user);
  const passwords = {
    hash: vi
      .fn<(password: string) => Promise<string>>()
      .mockResolvedValue('new-hash'),
    verify: vi
      .fn<(password: string, hash: string) => Promise<boolean>>()
      .mockResolvedValue(true),
  };
  const store = {
    ...users,
    isEmailTaken: vi
      .fn<AccountActionStore['isEmailTaken']>()
      .mockResolvedValue(false),
    findByTokenHash: vi
      .fn<AccountActionStore['findByTokenHash']>()
      .mockResolvedValue(null),
    findLatest: vi
      .fn<AccountActionStore['findLatest']>()
      .mockResolvedValue(null),
    create: vi.fn<AccountActionStore['create']>().mockResolvedValue(undefined),
    recordAttempt: vi
      .fn<AccountActionStore['recordAttempt']>()
      .mockResolvedValue(undefined),
    consume: vi.fn<AccountActionStore['consume']>().mockResolvedValue(undefined),
    retire: vi.fn<AccountActionStore['retire']>().mockResolvedValue(undefined),
  } satisfies AccountActionStore;
  const transaction = vi.fn(
    <T>(
      _lock: AccountActionLock,
      work: (store: AccountActionStore) => Promise<T>,
    ) => work(store),
  );
  const issued = (overrides: Partial<AccountAction> = {}): AccountAction => ({
    ...issueAccountAction(user, {
      id: 'action-1',
      purpose: 'RESET_PASSWORD',
      tokenHash: otpHash(),
      emailNormalized: user.emailNormalized,
      now,
    }),
    ...overrides,
  });
  const message = { subject: 'Rendered subject', text: 'Rendered message' };
  const messages = {
    build: vi
      .fn<AccountActionMessageBuilder['build']>()
      .mockReturnValue(message),
    emailChangeNotice: vi
      .fn<AccountActionMessageBuilder['emailChangeNotice']>()
      .mockReturnValue({ subject: 'Notice subject', text: 'Notice' }),
  } satisfies AccountActionMessageBuilder;
  const attempts = {
    hit: vi.fn<LoginAttemptLimiter['hit']>().mockResolvedValue(0),
    clear: vi.fn<LoginAttemptLimiter['clear']>().mockResolvedValue(undefined),
  } satisfies LoginAttemptLimiter;
  let nextId = 0;
  const service = new AccountActionsService(
    users,
    passwords,
    { transaction: transaction as never },
    { resetOtpSecret },
    messages,
    attempts,
    { next: () => `id-${++nextId}` },
    { now: () => now },
  );
  return {
    user,
    users,
    passwords,
    store,
    transaction,
    issued,
    messages,
    message,
    attempts,
    service,
  };
}

describe('AccountActionsService', () => {
  it('queues the rendered OTP message with an account-bound keyed hash and a 15-minute lifetime', async () => {
    const { store, transaction, users, messages, message, service, user } =
      fixture();
    await expect(
      service.requestPasswordReset(' USER@EXAMPLE.COM '),
    ).resolves.toBeUndefined();
    expect(users.findByEmail).toHaveBeenCalledWith('user@example.com');
    expect(transaction.mock.calls[0][0]).toEqual({ userId: user.id });
    const [action, mails] = store.create.mock.calls[0];
    const sentOtp = messages.build.mock.calls[0][0].token;
    // 31^8 codes: too many to guess, even with a new code every minute.
    expect(sentOtp).toMatch(/^[2-9A-HJKMNP-Z]{8}$/);
    expect(messages.build).toHaveBeenCalledOnce();
    expect(messages.build).toHaveBeenCalledWith({
      purpose: 'RESET_PASSWORD',
      token: sentOtp,
      expiresInMinutes: 15,
    });
    expect(action).toEqual({
      id: 'id-1',
      user,
      purpose: 'RESET_PASSWORD',
      tokenHash: createHmac('sha256', resetOtpSecret)
        .update(
          JSON.stringify([
            'marketplace:password-reset:otp:v1',
            'id-1',
            'user@example.com',
            sentOtp,
          ]),
        )
        .digest('hex'),
      emailNormalized: 'user@example.com',
      authVersion: 3,
      attempts: 0,
      createdAt: now,
      expiresAt: minutes(15),
      consumedAt: null,
    });
    expect(action.tokenHash).not.toBe(
      createHash('sha256').update(sentOtp).digest('hex'),
    );
    expect(mails).toEqual([
      {
        id: 'id-2',
        to: 'user@example.com',
        ...message,
        expiresAt: minutes(15),
      },
    ]);
  });

  it('retires the previous code before saving the new one', async () => {
    const { service, store } = fixture();
    await service.requestPasswordReset('user@example.com');
    expect(store.retire).toHaveBeenCalledExactlyOnceWith(
      'user-1',
      'RESET_PASSWORD',
      now,
    );
    expect(store.retire.mock.invocationCallOrder[0]).toBeLessThan(
      store.create.mock.invocationCallOrder[0],
    );
  });

  it('keeps the current code while the last one is under a minute old', async () => {
    const { service, store, issued } = fixture();
    store.findLatest.mockResolvedValue(
      issued({ createdAt: new Date(now.getTime() - 59_999) }),
    );
    await service.requestPasswordReset('user@example.com');
    expect(store.findLatest).toHaveBeenCalledWith('user-1', 'RESET_PASSWORD');
    expect(store.retire).not.toHaveBeenCalled();
    expect(store.create).not.toHaveBeenCalled();
  });

  it('issues nothing when the account changed after it was read', async () => {
    const { service, store, users, user } = fixture();
    users.findById.mockResolvedValue({ ...user, authVersion: 4 });
    await service.requestPasswordReset('user@example.com');
    expect(store.retire).not.toHaveBeenCalled();
    expect(store.create).not.toHaveBeenCalled();
  });

  it.each([
    { name: 'missing', user: null },
    { name: 'locked', user: { status: 'LOCKED' as const } },
    { name: 'deleted', user: { deletedAt: new Date() } },
  ])('returns the same empty result for a $name account', async ({ user }) => {
    const { service, users, transaction } = fixture(user ?? {});
    if (user === null) users.findByEmail.mockResolvedValue(null);
    await expect(
      service.requestPasswordReset('user@example.com'),
    ).resolves.toBeUndefined();
    await expect(
      service.requestVerification('user@example.com'),
    ).resolves.toBeUndefined();
    expect(transaction).not.toHaveBeenCalled();
  });

  it('does not issue another verification token for a verified email', async () => {
    const { service, transaction } = fixture({ emailVerifiedAt: new Date() });
    await service.requestVerification('user@example.com');
    expect(transaction).not.toHaveBeenCalled();
  });

  it('gives verification links a 24-hour lifetime', async () => {
    const { service, store } = fixture();
    await service.requestVerification('user@example.com');
    expect(store.create.mock.calls[0][0]).toMatchObject({
      purpose: 'VERIFY_EMAIL',
      expiresAt: minutes(24 * 60),
    });
  });

  it.each(['', 'short', 'a'.repeat(44), '<'.repeat(43), ' '.repeat(43)])(
    'rejects malformed tokens before touching storage',
    async (invalid) => {
      const { service, transaction } = fixture();
      await expect(service.verifyEmail(invalid)).rejects.toBeInstanceOf(
        InvalidAccountActionError,
      );
      await expect(service.confirmEmailChange(invalid)).rejects.toBeInstanceOf(
        InvalidAccountActionError,
      );
      expect(transaction).not.toHaveBeenCalled();
    },
  );

  it('verifies the email with a link and keeps sessions alive', async () => {
    const { service, store, transaction, issued, user } = fixture();
    const action = issued({ purpose: 'VERIFY_EMAIL', tokenHash: linkHash });
    store.findByTokenHash.mockResolvedValue(action);
    await service.verifyEmail(linkToken);
    expect(transaction.mock.calls[0][0]).toEqual({ tokenHash: linkHash });
    expect(store.findByTokenHash).toHaveBeenCalledWith(linkHash);
    expect(store.consume).toHaveBeenCalledExactlyOnceWith('action-1', now);
    expect(store.save).toHaveBeenCalledExactlyOnceWith(
      { ...user, emailVerifiedAt: now, updatedAt: now },
      3,
    );
    expect(store.revokeCredentials).not.toHaveBeenCalled();
  });

  it('moves the account to the confirmed email and revokes its credentials', async () => {
    const { service, store, issued, user } = fixture();
    store.findByTokenHash.mockResolvedValue(
      issued({
        purpose: 'CHANGE_EMAIL',
        tokenHash: linkHash,
        emailNormalized: 'new@example.com',
      }),
    );
    await service.confirmEmailChange(linkToken);
    expect(store.consume).toHaveBeenCalledExactlyOnceWith('action-1', now);
    expect(store.save).toHaveBeenCalledExactlyOnceWith(
      {
        ...user,
        emailNormalized: 'new@example.com',
        emailVerifiedAt: now,
        authVersion: 4,
        updatedAt: now,
      },
      3,
    );
    expect(store.revokeCredentials).toHaveBeenCalledExactlyOnceWith(
      'user-1',
      now,
    );
  });

  it('refuses to confirm an email that was taken after the request', async () => {
    const { service, store, issued } = fixture();
    store.findByTokenHash.mockResolvedValue(
      issued({ purpose: 'CHANGE_EMAIL', emailNormalized: 'new@example.com' }),
    );
    store.isEmailTaken.mockResolvedValue(true);
    await expect(service.confirmEmailChange(linkToken)).rejects.toBeInstanceOf(
      EmailAlreadyExistsError,
    );
    expect(store.isEmailTaken).toHaveBeenCalledWith('new@example.com');
    expect(store.save).not.toHaveBeenCalled();
  });

  it.each([
    ['unknown', null],
    ['issued for something else', { purpose: 'RESET_PASSWORD' as const }],
    ['used', { purpose: 'VERIFY_EMAIL' as const, consumedAt: now }],
    ['expired', { purpose: 'VERIFY_EMAIL' as const, expiresAt: now }],
    ['older than the credentials', { purpose: 'VERIFY_EMAIL' as const, authVersion: 2 }],
  ])('changes nothing for a link that is %s', async (_name, overrides) => {
    const { service, store, issued } = fixture();
    store.findByTokenHash.mockResolvedValue(overrides && issued(overrides));
    await expect(service.verifyEmail(linkToken)).rejects.toBeInstanceOf(
      InvalidAccountActionError,
    );
    expect(store.consume).not.toHaveBeenCalled();
    expect(store.save).not.toHaveBeenCalled();
  });

  it.each([
    '',
    '012345',
    'K7QM4TX',
    'K7QM4TXP9',
    'K7QM4TX0',
    'K7QM4TXI',
    ' K7QM4TXP',
    'K7QM4TXP ',
    'Ｋ7QM4TXP',
  ])(
    'rejects malformed OTP %j without claiming an attempt',
    async (invalid) => {
      const { service, transaction, passwords } = fixture();
      await expect(
        service.resetPassword('user@example.com', invalid, 'new-password'),
      ).rejects.toBeInstanceOf(InvalidAccountActionError);
      expect(transaction).not.toHaveBeenCalled();
      expect(passwords.hash).not.toHaveBeenCalled();
    },
  );

  it('does not spend an OTP attempt on an invalid new password', async () => {
    const { service, transaction } = fixture();
    await expect(
      service.resetPassword('user@example.com', otp, 'short'),
    ).rejects.toBeInstanceOf(InvalidAccountPasswordError);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('does not spend an OTP attempt on a password that is easy to guess', async () => {
    const { service, transaction } = fixture();
    await expect(
      service.resetPassword('user@example.com', otp, 'Password123'),
    ).rejects.toBeInstanceOf(GuessablePasswordError);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects a non-string password from a non-HTTP caller before claiming an attempt', async () => {
    const { service, transaction } = fixture();
    await expect(
      service.resetPassword('user@example.com', otp, null as unknown as string),
    ).rejects.toBeInstanceOf(InvalidAccountPasswordError);
    expect(transaction).not.toHaveBeenCalled();
  });

  it.each([
    ['no code was issued', null],
    ['the attempts are used up', { attempts: 5 }],
    ['the code was used', { consumedAt: now }],
    ['the code expired', { expiresAt: now }],
    ['the credentials changed since', { authVersion: 2 }],
  ])('spends no attempt and hashes nothing when %s', async (_name, overrides) => {
    const { service, store, passwords, issued } = fixture();
    store.findLatest.mockResolvedValue(overrides && issued(overrides));
    await expect(
      service.resetPassword('user@example.com', otp, 'new-password'),
    ).rejects.toBeInstanceOf(InvalidAccountActionError);
    expect(store.recordAttempt).not.toHaveBeenCalled();
    expect(passwords.hash).not.toHaveBeenCalled();
    expect(store.save).not.toHaveBeenCalled();
  });

  it('accepts a code typed in lower case, normalizes its email and saves only the password hash', async () => {
    const { service, store, transaction, passwords, issued, user } = fixture();
    const action = issued({ attempts: 4 });
    store.findLatest.mockResolvedValue(action);
    store.findByTokenHash.mockResolvedValue(action);
    await service.resetPassword(
      ' USER@EXAMPLE.COM ',
      otp.toLowerCase(),
      'new-password',
    );
    expect(transaction.mock.calls.map(([lock]) => lock)).toEqual([
      { emailNormalized: 'user@example.com' },
      { tokenHash: action.tokenHash },
    ]);
    expect(store.recordAttempt).toHaveBeenCalledExactlyOnceWith(action);
    expect(passwords.hash).toHaveBeenCalledWith('new-password');
    expect(store.consume).toHaveBeenCalledExactlyOnceWith('action-1', now);
    expect(store.save).toHaveBeenCalledExactlyOnceWith(
      { ...user, passwordHash: 'new-hash', authVersion: 4, updatedAt: now },
      3,
    );
    expect(store.revokeCredentials).toHaveBeenCalledExactlyOnceWith(
      'user-1',
      now,
    );
  });

  it('spends an attempt but does not hash the password for an incorrect code', async () => {
    const { service, store, passwords, issued } = fixture();
    store.findLatest.mockResolvedValue(issued());
    await expect(
      service.resetPassword('user@example.com', 'ZZZZZZZZ', 'new-password'),
    ).rejects.toBeInstanceOf(InvalidAccountActionError);
    expect(store.recordAttempt).toHaveBeenCalledOnce();
    expect(passwords.hash).not.toHaveBeenCalled();
    expect(store.save).not.toHaveBeenCalled();
  });

  it.each([
    { name: 'account', tokenHash: otpHash('other@example.com') },
    { name: 'issuance', tokenHash: otpHash('user@example.com', 'action-2') },
  ])('rejects a hash from a different $name', async ({ tokenHash }) => {
    const { service, store, passwords, issued } = fixture();
    store.findLatest.mockResolvedValue(issued({ tokenHash }));
    await expect(
      service.resetPassword('user@example.com', otp, 'new-password'),
    ).rejects.toBeInstanceOf(InvalidAccountActionError);
    expect(passwords.hash).not.toHaveBeenCalled();
  });

  it('stops when the code is used up during password hashing without retrying a new challenge', async () => {
    const { service, store, passwords, issued } = fixture();
    store.findLatest.mockResolvedValue(issued());
    store.findByTokenHash.mockResolvedValue(issued({ consumedAt: now }));
    await expect(
      service.resetPassword('user@example.com', otp, 'new-password'),
    ).rejects.toBeInstanceOf(InvalidAccountActionError);
    expect(passwords.hash).toHaveBeenCalledOnce();
    expect(store.recordAttempt).toHaveBeenCalledOnce();
    expect(store.save).not.toHaveBeenCalled();
  });

  it('requires the current password before disclosing whether a new email exists', async () => {
    const { service, store, passwords, transaction } = fixture();
    passwords.verify.mockResolvedValue(false);
    await expect(
      service.requestEmailChange('user-1', 'next@example.com', 'wrong'),
    ).rejects.toBeInstanceOf(IncorrectAccountPasswordError);
    expect(store.isEmailTaken).not.toHaveBeenCalled();
    expect(transaction).not.toHaveBeenCalled();
  });

  it('stops checking the current password after too many wrong guesses', async () => {
    const { service, attempts, passwords, transaction } = fixture();
    attempts.hit.mockResolvedValue(300);
    await expect(
      service.requestEmailChange('user-1', 'next@example.com', 'password'),
    ).rejects.toEqual(new TooManyPasswordAttemptsError(300));
    expect(attempts.hit).toHaveBeenCalledWith('user-1', 10, 900_000);
    expect(passwords.verify).not.toHaveBeenCalled();
    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects the current email and an email already in use', async () => {
    const { service, store } = fixture();
    await expect(
      service.requestEmailChange('user-1', 'USER@example.com', 'password'),
    ).rejects.toBeInstanceOf(InvalidEmailChangeError);
    store.isEmailTaken.mockResolvedValue(true);
    await expect(
      service.requestEmailChange('user-1', 'next@example.com', 'password'),
    ).rejects.toBeInstanceOf(EmailAlreadyExistsError);
    expect(store.isEmailTaken).toHaveBeenCalledWith('next@example.com');
    expect(store.create).not.toHaveBeenCalled();
  });

  it.each(['invalid', 'invalid@example', 'a'.repeat(250) + '@example.com'])(
    'rejects invalid email %j from a non-HTTP caller after checking password proof',
    async (newEmail) => {
      const { service, passwords, transaction } = fixture();
      await expect(
        service.requestEmailChange('user-1', newEmail, 'password'),
      ).rejects.toBeInstanceOf(InvalidEmailChangeError);
      expect(passwords.verify).toHaveBeenCalledOnce();
      expect(transaction).not.toHaveBeenCalled();
    },
  );

  it('sends the email-change link to the new email and a warning to the current one', async () => {
    const { service, store, message } = fixture();
    await service.requestEmailChange('user-1', ' NEW@EXAMPLE.COM ', 'password');
    const [action, mails] = store.create.mock.calls[0];
    expect(action).toMatchObject({
      purpose: 'CHANGE_EMAIL',
      emailNormalized: 'new@example.com',
      authVersion: 3,
    });
    expect(mails).toEqual([
      {
        id: 'id-2',
        to: 'new@example.com',
        ...message,
        expiresAt: minutes(15),
      },
      {
        id: 'id-3',
        to: 'user@example.com',
        subject: 'Notice subject',
        text: 'Notice',
        expiresAt: minutes(24 * 60),
      },
    ]);
  });

  it('does not pretend an email change was sent when it was held back', async () => {
    const { service, store, issued } = fixture();
    store.findLatest.mockResolvedValue(issued({ purpose: 'CHANGE_EMAIL' }));
    await expect(
      service.requestEmailChange('user-1', 'new@example.com', 'password'),
    ).rejects.toBeInstanceOf(EmailChangeTooSoonError);
  });
});
