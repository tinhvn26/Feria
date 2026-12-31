import type {
  AuthSession,
  SessionAccount,
} from '../../domain/entities/auth-session.js';
import type { UserLock, UserStore } from './user.repository.js';

export const SESSION_REPOSITORY = Symbol('SESSION_REPOSITORY');

export type SessionLock = UserLock | { sessionId: string };

export interface SessionRecord {
  session: AuthSession;
  account: SessionAccount;
  twoFactorEnabled: boolean;
}

export interface SessionStore extends Pick<
  UserStore,
  'findById' | 'save' | 'revokeCredentials'
> {
  find(sessionId: string, userId: string): Promise<SessionRecord | null>;
  create(session: AuthSession): Promise<void>;
  saveSession(session: AuthSession, expectedRefreshTokenHash: string): Promise<void>;
}

export interface SessionRepository {
  transaction<T>(lock: SessionLock, work: (store: SessionStore) => Promise<T>): Promise<T>;
  find(sessionId: string, userId: string): Promise<SessionRecord | null>;
  revoke(sessionId: string, userId: string, now: Date): Promise<void>;
  listActive(userId: string, now: Date): Promise<AuthSession[]>;
}
