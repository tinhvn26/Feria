import type { User } from '../../domain/entities/user.js';
import {
  assertKeepsAdministrator,
  isActiveAdministrator,
} from '../../domain/policies/user-security.policy.js';
import type { UserStore } from '../ports/user.repository.js';

export async function assertAdministratorRemains(
  store: Pick<UserStore, 'countActiveAdministrators'>,
  before: User,
  after: User,
): Promise<void> {
  if (!isActiveAdministrator(before) || isActiveAdministrator(after)) return;
  assertKeepsAdministrator(
    before,
    after,
    await store.countActiveAdministrators(),
  );
}
