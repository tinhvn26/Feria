import { describe, expect, it } from 'vitest';
import { isGuessablePassword } from './password-strength.policy.js';

const email = 'tinhdang6868@example.com';

describe('isGuessablePassword', () => {
  it.each([
    '12345678',
    '01011990',
    '0901 234 567',
    ' '.repeat(8),
    'aaaaaaaa',
    '🔐'.repeat(8),
  ])('refuses digits only or one repeated character: %j', (password) => {
    expect(isGuessablePassword(password, email)).toBe(true);
  });

  it.each([
    'password',
    'Password123!',
    'P@ssw0rd2026',
    '1q2w3e4r',
    '1qaz2wsx',
    'Aa@123456',
    'iloveyou',
    'matkhau123',
    'AnhYeuEm123',
    'Marketplace1',
    'Feria2026!',
  ])(
    'refuses a common word with digits or symbols around it: %s',
    (password) => {
      expect(isGuessablePassword(password, email)).toBe(true);
    },
  );

  it.each([
    'tinhdang6868@example.com',
    'TINHDANG6868',
    'tinhdang123',
    'Tinhdang@2026',
  ])('refuses the account email or its name: %s', (password) => {
    expect(isGuessablePassword(password, email)).toBe(true);
  });

  it.each([
    'mua-gao-nho-re-trai',
    'tinhdang-thich-ca-phe',
    'my password is long',
    'Marketplace-Demo-2026',
    'IdentityTestPassword123!',
    '🔐🔑'.repeat(4),
  ])('keeps passwords that only contain such a word: %s', (password) => {
    expect(isGuessablePassword(password, email)).toBe(false);
  });

  it('does not match an email name made of digits against every password', () => {
    expect(isGuessablePassword('k7#qm!4tXp', '123456@example.com')).toBe(false);
  });
});
