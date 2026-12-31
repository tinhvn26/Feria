import type { TwoFactor } from '../../domain/entities/two-factor.js';
import type { UserLock, UserStore } from './user.repository.js';

export const TWO_FACTOR_REPOSITORY = Symbol('TWO_FACTOR_REPOSITORY');

export interface TwoFactorStore extends Pick<
  UserStore,
  'findById' | 'save' | 'retainSession' | 'revokeCredentials'
> {
  find(userId: string): Promise<TwoFactor | null>;
  saveTwoFactor(twoFactor: TwoFactor): Promise<void>;
}

export interface TwoFactorRepository {
  transaction<T>(lock: UserLock, work: (store: TwoFactorStore) => Promise<T>): Promise<T>;
  find(userId: string): Promise<TwoFactor | null>;
  remove(userId: string): Promise<boolean>;
}
