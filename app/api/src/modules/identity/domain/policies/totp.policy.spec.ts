import { describe, expect, it } from 'vitest';
import { findTotpStep, toBase32, totpCode, totpSetupUri } from './totp.policy.js';

// RFC 6238, appendix B (SHA-1), cut to 6 digits.
const secret = Buffer.from('12345678901234567890');
const at = (seconds: number) => new Date(seconds * 1000);

describe('TOTP codes', () => {
  it.each([
    [59, '287082'],
    [1111111109, '081804'],
    [1111111111, '050471'],
    [1234567890, '005924'],
    [2000000000, '279037'],
    [20000000000, '353130'],
  ])('match the RFC 6238 vector at %i seconds', (seconds, code) => {
    const step = Math.floor(seconds / 30);
    expect(totpCode(secret, step)).toBe(code);
    expect(findTotpStep(secret, code, at(seconds))).toBe(step);
  });

  it('accepts a clock one step off either way, and no more', () => {
    const now = at(1111111111);
    const step = Math.floor(1111111111 / 30);
    for (const offset of [-1, 0, 1])
      expect(findTotpStep(secret, totpCode(secret, step + offset), now)).toBe(step + offset);
    for (const offset of [-2, 2])
      expect(findTotpStep(secret, totpCode(secret, step + offset), now)).toBeNull();
  });

  it.each(['', '05047', '0504711', '05047a', '０５０４７１'])(
    'refuses %j',
    (code) => {
      expect(findTotpStep(secret, code, at(1111111111))).toBeNull();
    },
  );
});

describe('the setup link', () => {
  it('carries the secret in base32 and names the account', () => {
    expect(toBase32(secret)).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    expect(toBase32(Buffer.from('foobar'))).toBe('MZXW6YTBOI');
    const uri = new URL(totpSetupUri(secret, 'admin+shop@example.com'));
    expect(uri.protocol).toBe('otpauth:');
    expect(decodeURIComponent(uri.pathname)).toMatch(/Marketplace:admin\+shop@example\.com$/);
    expect(Object.fromEntries(uri.searchParams)).toEqual({
      secret: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',
      issuer: 'Marketplace',
    });
  });
});
