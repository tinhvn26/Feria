import { describe, expect, it } from 'vitest';
import {
  isSessionActive,
  revokeSession,
  rotateSession,
  type AuthSession,
  type SessionAccount,
} from './auth-session.js';

const now = new Date('2026-10-08T10:00:00.000Z');
const account: SessionAccount = {
  status: 'ACTIVE',
  deletedAt: null,
  authVersion: 3,
  role: 'CUSTOMER',
};
const session: AuthSession = Object.freeze({
  id: 'session',
  userId: 'user',
  authVersion: 3,
  refreshTokenHash: 'hash',
  createdAt: new Date('2026-10-01T10:00:00.001Z'),
  lastUsedAt: new Date('2026-10-01T10:00:00.001Z'),
  expiresAt: new Date('2026-10-08T10:00:00.001Z'),
  revokedAt: null,
});

describe('isSessionActive', () => {
  it('accepts a session until its exact deadline', () => {
    expect(isSessionActive(session, account, now)).toBe(true);
    expect(isSessionActive(session, account, session.expiresAt)).toBe(false);
  });

  it.each([
    [{ revokedAt: now }, {}],
    [{ authVersion: 2 }, {}],
    [{}, { authVersion: 4 }],
    [{}, { status: 'LOCKED' as const }],
    [{}, { deletedAt: now }],
  ])('rejects session %j of account %j', (changes, accountChanges) => {
    expect(
      isSessionActive(
        { ...session, ...changes },
        { ...account, ...accountChanges },
        now,
      ),
    ).toBe(false);
  });
});

describe('session changes', () => {
  it('rotates the token without moving the deadline', () => {
    expect(rotateSession(session, 'next-hash', now)).toEqual({
      ...session,
      refreshTokenHash: 'next-hash',
      lastUsedAt: now,
    });
  });

  it('revokes', () => {
    expect(revokeSession(session, now)).toEqual({ ...session, revokedAt: now });
  });
});
