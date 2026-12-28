import { describe, expect, it } from 'vitest';
import { fakeUserStore } from '../../../../../test/support/fake-user-store.js';
import type { User } from '../../domain/entities/user.js';
import { BootstrapAdminService } from './bootstrap-admin.service.js';

const now = new Date('2030-01-02T03:04:05.000Z');

function setup(change: Partial<User> = {}) {
  const user: User = {
    id: 'account-id',
    fullName: 'Customer',
    emailNormalized: 'customer@example.com',
    passwordHash: 'hash',
    phoneNumber: null,
    status: 'ACTIVE',
    role: 'CUSTOMER',
    emailVerifiedAt: null,
    authVersion: 5,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    ...change,
  };
  const store = fakeUserStore(user);
  store.countActiveAdministrators.mockResolvedValue(0);
  return {
    user,
    store,
    service: new BootstrapAdminService(store, { now: () => now }),
  };
}

describe('BootstrapAdminService', () => {
  it('promotes the account and revokes its credentials', async () => {
    const { user, store, service } = setup();
    expect(await service.run('  Customer@Example.com ')).toEqual({
      id: user.id,
      email: user.emailNormalized,
      alreadyAdmin: false,
    });
    expect(store.transaction).toHaveBeenCalledWith(
      { emailNormalized: 'customer@example.com' },
      expect.any(Function),
    );
    expect(store.save).toHaveBeenCalledExactlyOnceWith(
      { ...user, role: 'ADMIN', authVersion: 6, updatedAt: now },
      5,
    );
    expect(store.revokeCredentials).toHaveBeenCalledExactlyOnceWith(
      user.id,
      now,
    );
  });

  it('changes nothing for an account that is already an administrator', async () => {
    const { user, store, service } = setup({ role: 'ADMIN' });
    store.countActiveAdministrators.mockResolvedValue(1);
    expect(await service.run(user.emailNormalized)).toMatchObject({
      alreadyAdmin: true,
    });
    expect(store.save).not.toHaveBeenCalled();
    expect(store.revokeCredentials).not.toHaveBeenCalled();
  });

  it('refuses a second administrator', async () => {
    const { user, store, service } = setup();
    store.countActiveAdministrators.mockResolvedValue(1);
    await expect(service.run(user.emailNormalized)).rejects.toThrow(
      'Đã có quản trị viên đang hoạt động; hãy dùng API quản trị để quản lý vai trò',
    );
    expect(store.save).not.toHaveBeenCalled();
  });

  it('refuses a locked or missing account and an invalid email', async () => {
    const { user, store, service } = setup({ status: 'LOCKED' });
    const unavailable = 'Cần tài khoản đang hoạt động, chưa bị xoá';
    await expect(service.run(user.emailNormalized)).rejects.toThrow(unavailable);
    store.findByEmail.mockResolvedValue(null);
    await expect(service.run(user.emailNormalized)).rejects.toThrow(unavailable);
    store.transaction.mockClear();
    await expect(service.run('not-an-email')).rejects.toThrow(
      'Cần email hợp lệ',
    );
    expect(store.transaction).not.toHaveBeenCalled();
  });
});
