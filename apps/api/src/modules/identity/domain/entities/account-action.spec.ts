import { describe, expect, it } from 'vitest';
import { issueAccountAction } from './account-action.js';
import { createUser } from './user.js';

const now = new Date('2026-10-08T10:00:00.000Z');
const user = {
  ...createUser({
    id: 'user-1',
    fullName: 'An Nguyen',
    email: 'an@x.vn',
    passwordHash: 'hash',
    now,
  }),
  authVersion: 3,
};

describe('issueAccountAction', () => {
  it('starts unused and bound to the credentials the account has now', () => {
    expect(
      issueAccountAction(user, {
        id: 'action-1',
        purpose: 'CHANGE_EMAIL',
        tokenHash: 'token-hash',
        emailNormalized: 'new@x.vn',
        now,
      }),
    ).toEqual({
      id: 'action-1',
      user,
      purpose: 'CHANGE_EMAIL',
      tokenHash: 'token-hash',
      emailNormalized: 'new@x.vn',
      authVersion: 3,
      attempts: 0,
      createdAt: now,
      expiresAt: new Date('2026-10-08T10:15:00.000Z'),
      consumedAt: null,
    });
  });

  it('keeps a verification link for a day', () => {
    expect(
      issueAccountAction(user, {
        id: 'action-1',
        purpose: 'VERIFY_EMAIL',
        tokenHash: 'token-hash',
        emailNormalized: user.emailNormalized,
        now,
      }).expiresAt,
    ).toEqual(new Date('2026-10-09T10:00:00.000Z'));
  });
});
