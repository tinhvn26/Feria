import { isUserActive, type User } from './user.js';

export interface AuthSession {
  id: string;
  userId: string;
  authVersion: number;
  refreshTokenHash: string;
  expiresAt: Date;
  createdAt: Date;
  lastUsedAt: Date;
  revokedAt: Date | null;
}

export type SessionAccount = Pick<User, 'status' | 'deletedAt' | 'authVersion' | 'role'>;

export function isSessionActive(session: AuthSession, account: SessionAccount, now: Date): boolean {
  return (
    session.revokedAt === null &&
    session.expiresAt.getTime() > now.getTime() &&
    session.authVersion === account.authVersion &&
    isUserActive(account)
  );
}

export function rotateSession(session: AuthSession, refreshTokenHash: string, now: Date): AuthSession {
  return { ...session, refreshTokenHash, lastUsedAt: now };
}

export function revokeSession(session: AuthSession, now: Date): AuthSession {
  return { ...session, revokedAt: now };
}
