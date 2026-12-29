import { describe, expect, it, vi } from 'vitest';
import { fakeUserStore } from '../../../../../test/support/fake-user-store.js';
import type { User } from '../../domain/entities/user.js';
import {
  GuessablePasswordError,
  InvalidFullNameError,
} from '../../domain/errors/auth.errors.js';
import {
  AccountChangedError,
  IncorrectPasswordError,
  EmptyProfileUpdateError,
  InvalidAccountInputError,
  LastAdminError,
  TooManyPasswordAttemptsError,
  UserUnavailableError,
} from '../../domain/errors/users.errors.js';
import type { LoginAttemptLimiter } from '../ports/login-attempt-limiter.js';
import type { PasswordHasher } from '../ports/password-hasher.js';
import type { UserProfileRepository } from '../ports/user.repository.js';
import { UsersService } from './users.service.js';

const now = new Date('2030-01-02T03:04:05.000Z');

function setup() {
  const user: User = {
    id: 'account-id',
    fullName: 'Customer',
    emailNormalized: 'customer@example.com',
    passwordHash: 'stored-secret-hash',
    phoneNumber: null,
    status: 'ACTIVE',
    role: 'CUSTOMER',
    emailVerifiedAt: null,
    authVersion: 7,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
  };
  const store = fakeUserStore(user);
  const repository = {
    findById: vi
      .fn<UserProfileRepository['findById']>()
      .mockResolvedValue(user),
    findByEmail: vi.fn<UserProfileRepository['findByEmail']>(),
    findProfileById: vi
      .fn<UserProfileRepository['findProfileById']>()
      .mockResolvedValue({ user, avatarUrl: null, profileUpdatedAt: null }),
    transaction: store.transaction,
  } satisfies UserProfileRepository;
  const hasher = {
    hash: vi.fn<PasswordHasher['hash']>().mockResolvedValue('new-secret-hash'),
    verify: vi.fn<PasswordHasher['verify']>().mockResolvedValue(true),
  };
  const attempts = {
    hit: vi.fn<LoginAttemptLimiter['hit']>().mockResolvedValue(0),
    clear: vi.fn<LoginAttemptLimiter['clear']>().mockResolvedValue(undefined),
  } satisfies LoginAttemptLimiter;
  return {
    user,
    repository,
    store,
    hasher,
    attempts,
    service: new UsersService(repository, hasher, attempts, {
      now: () => now,
    }),
  };
}

describe('UsersService credential changes', () => {
  it('checks the current password, then saves the new hash and revokes credentials', async () => {
    const { user, store, hasher, service } = setup();
    await service.changePassword(user.id, {
      currentPassword: 'old-password',
      newPassword: 'new-password',
    });
    expect(hasher.verify).toHaveBeenCalledWith(
      'old-password',
      user.passwordHash,
    );
    expect(store.save).toHaveBeenCalledExactlyOnceWith(
      {
        ...user,
        passwordHash: 'new-secret-hash',
        authVersion: 8,
        updatedAt: now,
      },
      7,
    );
    expect(store.revokeCredentials).toHaveBeenCalledExactlyOnceWith(
      user.id,
      now,
    );
    // No transaction may stay open while a password is hashed.
    expect(hasher.hash.mock.invocationCallOrder[0]).toBeLessThan(
      store.transaction.mock.invocationCallOrder[0],
    );
  });

  it('does not hash or persist a new password when current-password proof fails', async () => {
    const { user, store, hasher, service } = setup();
    hasher.verify.mockResolvedValue(false);
    await expect(
      service.changePassword(user.id, {
        currentPassword: 'incorrect',
        newPassword: 'new-password',
      }),
    ).rejects.toBeInstanceOf(IncorrectPasswordError);
    expect(hasher.hash).not.toHaveBeenCalled();
    expect(store.transaction).not.toHaveBeenCalled();
  });

  it.each(['short', 'x'.repeat(129)])(
    'rejects invalid replacement password length',
    async (newPassword) => {
      const { user, store, service } = setup();
      await expect(
        service.changePassword(user.id, {
          currentPassword: 'old-password',
          newPassword,
        }),
      ).rejects.toBeInstanceOf(InvalidAccountInputError);
      expect(store.transaction).not.toHaveBeenCalled();
    },
  );

  it.each(['12345678', 'Customer@2026'])(
    'refuses a new password that is easy to guess: %s',
    async (newPassword) => {
      const { user, store, hasher, service } = setup();
      await expect(
        service.changePassword(user.id, {
          currentPassword: 'old-password',
          newPassword,
        }),
      ).rejects.toBeInstanceOf(GuessablePasswordError);
      expect(hasher.hash).not.toHaveBeenCalled();
      expect(store.transaction).not.toHaveBeenCalled();
    },
  );

  it('stops checking the current password after too many wrong guesses', async () => {
    const { user, store, hasher, attempts, service } = setup();
    attempts.hit.mockResolvedValue(300);
    const refused = new TooManyPasswordAttemptsError(300);
    await expect(
      service.changePassword(user.id, {
        currentPassword: 'old-password',
        newPassword: 'new-password',
      }),
    ).rejects.toEqual(refused);
    await expect(
      service.deleteAccount(user.id, 'old-password'),
    ).rejects.toEqual(refused);
    expect(attempts.hit).toHaveBeenCalledWith(user.id, 10, 900_000);
    expect(hasher.verify).not.toHaveBeenCalled();
    expect(store.transaction).not.toHaveBeenCalled();
  });

  it('forgets the wrong guesses only after the right password', async () => {
    const { user, hasher, attempts, service } = setup();
    hasher.verify.mockResolvedValueOnce(false);
    await expect(
      service.deleteAccount(user.id, 'wrong-password'),
    ).rejects.toBeInstanceOf(IncorrectPasswordError);
    expect(attempts.clear).not.toHaveBeenCalled();
    await service.deleteAccount(user.id, 'old-password');
    expect(attempts.clear).toHaveBeenCalledWith(user.id);
  });

  it('rejects replacing a password with itself', async () => {
    const { user, store, service } = setup();
    await expect(
      service.changePassword(user.id, {
        currentPassword: 'old-password',
        newPassword: 'old-password',
      }),
    ).rejects.toBeInstanceOf(InvalidAccountInputError);
    expect(store.transaction).not.toHaveBeenCalled();
  });

  it('accepts a current password at the Unicode character limit', async () => {
    const { user, store, hasher, service } = setup();
    const currentPassword = '😀'.repeat(128);
    await service.changePassword(user.id, {
      currentPassword,
      newPassword: 'new-password',
    });
    expect(hasher.verify).toHaveBeenCalledWith(
      currentPassword,
      user.passwordHash,
    );
    expect(store.save).toHaveBeenCalledOnce();
  });

  it('requires current-password proof before deleting the account', async () => {
    const { user, store, hasher, service } = setup();
    hasher.verify.mockResolvedValue(false);
    await expect(
      service.deleteAccount(user.id, 'wrong-password'),
    ).rejects.toBeInstanceOf(IncorrectPasswordError);
    expect(store.transaction).not.toHaveBeenCalled();
    hasher.verify.mockResolvedValue(true);
    await service.deleteAccount(user.id, 'correct-password');
    expect(store.save).toHaveBeenCalledExactlyOnceWith(
      { ...user, deletedAt: now, updatedAt: now, authVersion: 8 },
      7,
    );
    expect(store.revokeCredentials).toHaveBeenCalledExactlyOnceWith(
      user.id,
      now,
    );
    expect(store.countActiveAdministrators).not.toHaveBeenCalled();
  });

  it.each([
    null,
    { passwordHash: 'changed-hash' },
    { authVersion: 8 },
    { status: 'LOCKED' as const },
  ])(
    'refuses deletion when the account changed after the password check: %j',
    async (change) => {
      const { user, store, service } = setup();
      store.findById.mockResolvedValue(change && { ...user, ...change });
      await expect(
        service.deleteAccount(user.id, 'password'),
      ).rejects.toBeInstanceOf(AccountChangedError);
      expect(store.save).not.toHaveBeenCalled();
      expect(store.revokeCredentials).not.toHaveBeenCalled();
    },
  );

  it('refuses deletion of the last active administrator', async () => {
    const { user, repository, store, service } = setup();
    const admin = { ...user, role: 'ADMIN' as const };
    repository.findById.mockResolvedValue(admin);
    store.findById.mockResolvedValue(admin);
    store.countActiveAdministrators.mockResolvedValue(1);
    await expect(
      service.deleteAccount(user.id, 'password'),
    ).rejects.toBeInstanceOf(LastAdminError);
    expect(store.save).not.toHaveBeenCalled();
    store.countActiveAdministrators.mockResolvedValue(2);
    await service.deleteAccount(user.id, 'password');
    expect(store.save).toHaveBeenCalledOnce();
  });

  it.each([{ status: 'LOCKED' as const }, { deletedAt: new Date() }])(
    'refuses credential operations for unavailable accounts: %j',
    async (change) => {
      const { user, repository, store, hasher, service } = setup();
      repository.findById.mockResolvedValue({ ...user, ...change });
      await expect(
        service.deleteAccount(user.id, 'password'),
      ).rejects.toBeInstanceOf(UserUnavailableError);
      await expect(
        service.changePassword(user.id, {
          currentPassword: 'password',
          newPassword: 'new-password',
        }),
      ).rejects.toBeInstanceOf(UserUnavailableError);
      expect(hasher.verify).not.toHaveBeenCalled();
      expect(hasher.hash).not.toHaveBeenCalled();
      expect(store.transaction).not.toHaveBeenCalled();
    },
  );

  it('returns profile metadata without credential material', async () => {
    const { user, service } = setup();
    const profile = await service.getProfile(user.id);
    expect(profile).toMatchObject({ role: 'CUSTOMER', emailVerifiedAt: null });
    expect(profile).not.toHaveProperty('passwordHash');
    expect(profile).not.toHaveProperty('authVersion');
  });

  it('uses the latest profile timestamp without attaching avatar data to the account', async () => {
    const { user, repository, service } = setup();
    const profileUpdatedAt = new Date(user.updatedAt.getTime() + 1000);
    repository.findProfileById.mockResolvedValue({
      user,
      avatarUrl: 'https://example.com/avatar.png',
      profileUpdatedAt,
    });
    const profile = await service.getProfile(user.id);
    expect(profile.avatarUrl).toBe('https://example.com/avatar.png');
    expect(profile.updatedAt).toEqual(profileUpdatedAt);
    expect(profile.updatedAt).not.toBe(profileUpdatedAt);
    expect(user).not.toHaveProperty('avatarUrl');
  });

  it.each(['invalid-number', '123456', '+1234567890123456'])(
    'rejects an invalid phone before persisting any profile fields: %s',
    async (phoneNumber) => {
      const { user, store, service } = setup();
      await expect(
        service.updateProfile(user.id, {
          fullName: 'Updated Name',
          phoneNumber,
          avatarUrl: 'https://example.com/avatar.png',
        }),
      ).rejects.toBeInstanceOf(InvalidAccountInputError);
      expect(store.save).not.toHaveBeenCalled();
      expect(store.saveAvatar).not.toHaveBeenCalled();
    },
  );

});

describe('UsersService profile changes', () => {
  it('normalizes name and phone together without forwarding privileged or unknown fields', async () => {
    const { user, store, hasher, service } = setup();
    const saved = {
      ...user,
      fullName: 'Nguyễn Văn An',
      phoneNumber: '+84901234567',
      updatedAt: now,
    };
    store.findProfileById.mockResolvedValue({
      user: saved,
      avatarUrl: 'https://example.com/avatar.png',
      profileUpdatedAt: null,
    });
    const changes = {
      fullName: '  Nguyễn Văn An  ',
      phoneNumber: '  +84901234567  ',
      avatarUrl: 'https://example.com/avatar.png',
      role: 'ADMIN',
      status: 'LOCKED',
      emailNormalized: 'injected@example.com',
      passwordHash: 'injected-hash',
      authVersion: 0,
    };
    const result = await service.updateProfile(user.id, changes);
    expect(store.save).toHaveBeenCalledExactlyOnceWith(saved, 7);
    expect(store.saveAvatar).toHaveBeenCalledExactlyOnceWith(
      user.id,
      'https://example.com/avatar.png',
    );
    expect(store.revokeCredentials).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      fullName: 'Nguyễn Văn An',
      phoneNumber: '+84901234567',
      role: 'CUSTOMER',
      status: 'ACTIVE',
    });
    expect(result).not.toHaveProperty('passwordHash');
    expect(result).not.toHaveProperty('authVersion');
    expect(hasher.hash).not.toHaveBeenCalled();
    expect(user.authVersion).toBe(7);
  });

  it('preserves omitted fields and clears the ones set to null', async () => {
    const { user, store, service } = setup();
    const current = { ...user, phoneNumber: '+84901234567' };
    store.findById.mockResolvedValue(current);
    await service.updateProfile(user.id, {
      phoneNumber: null,
      avatarUrl: null,
    });
    expect(store.save).toHaveBeenLastCalledWith(
      { ...current, phoneNumber: null, updatedAt: now },
      7,
    );
    expect(store.saveAvatar).toHaveBeenCalledExactlyOnceWith(user.id, null);
    await service.updateProfile(user.id, { fullName: 'Only Name' });
    expect(store.save).toHaveBeenLastCalledWith(
      { ...current, fullName: 'Only Name', updatedAt: now },
      7,
    );
    expect(store.saveAvatar).toHaveBeenCalledOnce();
  });

  it('does not save the account when only the avatar changes', async () => {
    const { user, store, service } = setup();
    await service.updateProfile(user.id, {
      fullName: user.fullName,
      avatarUrl: 'https://example.com/avatar.png',
    });
    expect(store.save).not.toHaveBeenCalled();
    expect(store.saveAvatar).toHaveBeenCalledOnce();
  });

  it('rejects an empty update and invalid name before any persistence', async () => {
    const { user, store, service } = setup();
    await expect(service.updateProfile(user.id, {})).rejects.toBeInstanceOf(
      EmptyProfileUpdateError,
    );
    await expect(
      service.updateProfile(user.id, { fullName: ' \n ' }),
    ).rejects.toBeInstanceOf(InvalidFullNameError);
    expect(store.save).not.toHaveBeenCalled();
  });

  it.each([null, { status: 'LOCKED' as const }, { deletedAt: new Date() }])(
    'rejects unavailable profile reads: %j',
    async (change) => {
      const { user, repository, service } = setup();
      repository.findProfileById.mockResolvedValue(
        change === null
          ? null
          : {
              user: { ...user, ...change },
              avatarUrl: null,
              profileUpdatedAt: null,
            },
      );
      await expect(service.getProfile(user.id)).rejects.toBeInstanceOf(
        UserUnavailableError,
      );
    },
  );

  it.each([null, { status: 'LOCKED' as const }])(
    'refuses to update an unavailable account: %j',
    async (change) => {
      const { user, store, service } = setup();
      store.findById.mockResolvedValue(change && { ...user, ...change });
      await expect(
        service.updateProfile(user.id, { phoneNumber: null, avatarUrl: null }),
      ).rejects.toBeInstanceOf(UserUnavailableError);
      expect(store.save).not.toHaveBeenCalled();
      expect(store.saveAvatar).not.toHaveBeenCalled();
    },
  );
});
