import { accountActionLifetimeMinutes } from '../policies/account-action.policy.js';
import type { AccountActionPurpose } from '../types/account-action-purpose.type.js';
import type { User } from './user.js';

export interface AccountAction {
  id: string;
  user: User;
  purpose: AccountActionPurpose;
  tokenHash: string;
  emailNormalized: string;
  authVersion: number;
  attempts: number;
  createdAt: Date;
  expiresAt: Date;
  consumedAt: Date | null;
}

export interface IssueAccountActionInput {
  readonly id: string;
  readonly purpose: AccountActionPurpose;
  readonly tokenHash: string;
  readonly emailNormalized: string;
  readonly now: Date;
}

export function issueAccountAction(user: User, input: IssueAccountActionInput): AccountAction {
  const lifetime = accountActionLifetimeMinutes(input.purpose) * 60_000;
  return {
    id: input.id,
    user,
    purpose: input.purpose,
    tokenHash: input.tokenHash,
    emailNormalized: input.emailNormalized,
    authVersion: user.authVersion,
    attempts: 0,
    createdAt: input.now,
    expiresAt: new Date(input.now.getTime() + lifetime),
    consumedAt: null,
  };
}
