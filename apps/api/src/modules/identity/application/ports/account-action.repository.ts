import type { AccountAction } from '../../domain/entities/account-action.js';
import type { AccountActionPurpose } from '../../domain/types/account-action-purpose.type.js';
import type { UserLock, UserStore } from './user.repository.js';

export const ACCOUNT_ACTION_REPOSITORY = Symbol('ACCOUNT_ACTION_REPOSITORY');

export type AccountActionLock = UserLock | { tokenHash: string };

export interface AccountActionMail {
  id: string;
  to: string;
  subject: string;
  text: string;
  expiresAt: Date;
}

export interface AccountActionStore extends Pick<
  UserStore,
  'findById' | 'findByEmail' | 'save' | 'revokeCredentials'
> {
  /** Counts deleted accounts too: they keep their address. */
  isEmailTaken(emailNormalized: string): Promise<boolean>;
  findByTokenHash(tokenHash: string): Promise<AccountAction | null>;
  findLatest(userId: string, purpose: AccountActionPurpose): Promise<AccountAction | null>;
  create(action: AccountAction, mails: readonly AccountActionMail[]): Promise<void>;
  recordAttempt(action: AccountAction): Promise<void>;
  consume(actionId: string, now: Date): Promise<void>;
  /** Voids every unused action of this purpose, with its unsent mail. */
  retire(userId: string, purpose: AccountActionPurpose, now: Date): Promise<void>;
}

export interface AccountActionRepository {
  transaction<T>(lock: AccountActionLock, work: (store: AccountActionStore) => Promise<T>): Promise<T>;
}
