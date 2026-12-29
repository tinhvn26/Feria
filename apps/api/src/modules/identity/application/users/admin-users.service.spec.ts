import { describe, expect, it, vi } from 'vitest';
import { fakeUserStore } from '../../../../../test/support/fake-user-store.js';
import type { User } from '../../domain/entities/user.js';
import type { UserRole } from '../../domain/types/user-role.type.js';
import type { UserStatus } from '../../domain/types/user-status.type.js';
import {
  AdminRequiredError,
  InvalidAccountInputError,
  LastAdminError,
  UserNotFoundError,
} from '../../domain/errors/users.errors.js';
import type {
  AdminUserRepository,
  UserListQuery,
} from '../ports/user.repository.js';
import { AdminUsersService } from './admin-users.service.js';

const now = new Date('2030-01-02T03:04:05.000Z');

function setup() {
  const user: User = {
    id: 'target-account',
    fullName: 'Customer',
    emailNormalized: 'customer@example.com',
    passwordHash: 'private-hash',
    phoneNumber: '+84901234567',
    status: 'ACTIVE',
    role: 'CUSTOMER',
    emailVerifiedAt: null,
    authVersion: 5,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
  };
  const actor: User = { ...user, id: 'actor', role: 'ADMIN' };
  const store = fakeUserStore(user);
  store.findById.mockResolvedValue(actor);
  const profile = { user, avatarUrl: null, profileUpdatedAt: null };
  const repository = {
    findProfileById: vi
      .fn<AdminUserRepository['findProfileById']>()
      .mockResolvedValue(profile),
    list: vi
      .fn<AdminUserRepository['list']>()
      .mockResolvedValue({ users: [profile], total: 21 }),
    transaction: store.transaction,
  } satisfies AdminUserRepository;
  return {
    user,
    actor,
    store,
    repository,
    service: new AdminUsersService(repository, { now: () => now }),
  };
}

describe('AdminUsersService', () => {
  it('saves status, role and deletion with a new authVersion and revokes credentials', async () => {
    const { user, actor, store, service } = setup();
    const result = await service.updateStatus(actor.id, user.id, 'LOCKED');
    await service.updateRole(actor.id, user.id, 'ADMIN');
    expect(await service.delete(actor.id, user.id)).toBeUndefined();
    expect(store.save.mock.calls).toEqual(
      [{ status: 'LOCKED' }, { role: 'ADMIN' }, { deletedAt: now }].map(
        (change) => [
          { ...user, ...change, authVersion: 6, updatedAt: now },
          5,
        ],
      ),
    );
    expect(store.revokeCredentials.mock.calls).toEqual(
      Array(3).fill([user.id, now]),
    );
    expect(store.transaction).toHaveBeenCalledWith(
      { userId: user.id },
      expect.any(Function),
    );
    expect(store.findById).toHaveBeenCalledWith(actor.id);
    expect(store.countActiveAdministrators).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      id: user.id,
      status: 'LOCKED',
      phoneNumber: '+84901234567',
      isEmailVerified: false,
    });
    expect(result).not.toHaveProperty('passwordHash');
    expect(result).not.toHaveProperty('authVersion');
  });

  it('does not save or revoke anything when the change has no effect', async () => {
    const { user, actor, store, service } = setup();
    await service.updateStatus(actor.id, user.id, 'ACTIVE');
    await service.updateRole(actor.id, user.id, 'CUSTOMER');
    expect(store.save).not.toHaveBeenCalled();
    expect(store.revokeCredentials).not.toHaveBeenCalled();
  });

  it.each([
    null,
    { role: 'CUSTOMER' as const },
    { status: 'LOCKED' as const },
  ])(
    'requires the actor to still be an active administrator: %j',
    async (change) => {
      const { user, actor, store, service } = setup();
      store.findById.mockResolvedValue(change && { ...actor, ...change });
      await expect(
        service.updateRole(actor.id, user.id, 'ADMIN'),
      ).rejects.toBeInstanceOf(AdminRequiredError);
      expect(store.save).not.toHaveBeenCalled();
    },
  );

  it('reports a target that no longer exists', async () => {
    const { user, actor, store, service } = setup();
    store.findProfileById.mockResolvedValue(null);
    await expect(service.delete(actor.id, user.id)).rejects.toBeInstanceOf(
      UserNotFoundError,
    );
    expect(store.save).not.toHaveBeenCalled();
  });

  it('keeps the last active administrator', async () => {
    const { actor, store, service } = setup();
    store.findProfileById.mockResolvedValue({
      user: actor,
      avatarUrl: null,
      profileUpdatedAt: null,
    });
    store.countActiveAdministrators.mockResolvedValue(1);
    for (const change of [
      () => service.updateStatus(actor.id, actor.id, 'LOCKED'),
      () => service.updateRole(actor.id, actor.id, 'CUSTOMER'),
      () => service.delete(actor.id, actor.id),
    ])
      await expect(change()).rejects.toBeInstanceOf(LastAdminError);
    expect(store.save).not.toHaveBeenCalled();
    expect(store.revokeCredentials).not.toHaveBeenCalled();
  });

  it.each([
    'USER',
    'EMPLOYEE',
    'SELLER',
    'admin',
    'ADMIN ',
    null,
    undefined,
    {},
  ])('rejects unsupported role intent before persistence: %j', async (role) => {
    const { user, store, service } = setup();
    await expect(
      service.updateRole('actor', user.id, role as UserRole),
    ).rejects.toBeInstanceOf(InvalidAccountInputError);
    expect(store.transaction).not.toHaveBeenCalled();
  });

  it.each(['CUSTOMER', 'EMPLOYER', 'ADMIN'] as const)(
    'accepts %s role assignment and filtering',
    async (role) => {
      const { user, repository, service } = setup();
      const result = await service.updateRole('actor', user.id, role);
      expect(result.role).toBe(role);
      await service.list({ page: 1, limit: 20, role });
      expect(repository.list).toHaveBeenCalledWith({
        page: 1,
        limit: 20,
        role,
        q: undefined,
      });
    },
  );

  it.each(['INACTIVE', 'locked', true, null, undefined])(
    'rejects unsupported status intent before persistence: %j',
    async (status) => {
      const { user, store, service } = setup();
      await expect(
        service.updateStatus('actor', user.id, status as UserStatus),
      ).rejects.toBeInstanceOf(InvalidAccountInputError);
      expect(store.transaction).not.toHaveBeenCalled();
    },
  );

  it('normalizes Unicode searches at the same character boundary as HTTP validation', async () => {
    const { repository, service } = setup();
    const q = '🙂'.repeat(100);
    const result = await service.list({ page: 2, limit: 20, q: `  ${q}  ` });
    expect(repository.list).toHaveBeenCalledWith({ page: 2, limit: 20, q });
    expect(result).toMatchObject({ total: 21, page: 2, limit: 20, pages: 2 });
    expect(result.users[0]).not.toHaveProperty('passwordHash');
    expect(result.users[0]).not.toHaveProperty('authVersion');
    await service.list({ page: 1, limit: 20, q: '   ' });
    expect(repository.list).toHaveBeenLastCalledWith({
      page: 1,
      limit: 20,
      q: '',
    });
  });

  it.each([
    { page: 0 },
    { limit: 0 },
    { limit: 101 },
    { page: Number.MAX_SAFE_INTEGER },
    { q: '🙂'.repeat(101) },
    { q: 123 },
    { role: 'SELLER' },
    { status: 'INACTIVE' },
  ])(
    'rejects invalid administrative searches before persistence: %j',
    async (change) => {
      const { repository, service } = setup();
      const query = { page: 1, limit: 20, ...change } as UserListQuery;
      await expect(service.list(query)).rejects.toBeInstanceOf(
        InvalidAccountInputError,
      );
      expect(repository.list).not.toHaveBeenCalled();
    },
  );

  it('reports an absent profile rather than projecting an unavailable account', async () => {
    const { repository, service } = setup();
    repository.findProfileById.mockResolvedValue(null);
    await expect(service.get('missing-account')).rejects.toBeInstanceOf(
      UserNotFoundError,
    );
  });
});
