import { vi } from 'vitest';
import type {
  UserLock,
  UserStore,
  UserTransactions,
} from '../../src/modules/identity/application/ports/user.repository.js';
import type { User } from '../../src/modules/identity/domain/entities/user.js';

/** A store that always reads `user`; `transaction` runs the work on it directly. */
export function fakeUserStore(user: User) {
  const store = {
    findById: vi.fn<UserStore['findById']>().mockResolvedValue(user),
    findByEmail: vi.fn<UserStore['findByEmail']>().mockResolvedValue(user),
    findProfileById: vi
      .fn<UserStore['findProfileById']>()
      .mockResolvedValue({ user, avatarUrl: null, profileUpdatedAt: null }),
    countActiveAdministrators: vi
      .fn<UserStore['countActiveAdministrators']>()
      .mockResolvedValue(2),
    save: vi.fn<UserStore['save']>().mockResolvedValue(undefined),
    saveAvatar: vi.fn<UserStore['saveAvatar']>().mockResolvedValue(undefined),
    retainSession: vi.fn<UserStore['retainSession']>().mockResolvedValue(true),
    revokeCredentials: vi
      .fn<UserStore['revokeCredentials']>()
      .mockResolvedValue(undefined),
  } satisfies UserStore;
  const transaction = vi.fn(
    <T>(_lock: UserLock, work: (store: UserStore) => Promise<T>) => work(store),
  );
  // vi.fn() loses the type parameter of a generic function.
  return {
    ...store,
    transaction: transaction as typeof transaction &
      UserTransactions['transaction'],
  };
}
