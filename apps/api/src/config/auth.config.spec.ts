import { afterEach, describe, expect, it, vi } from 'vitest';
import authConfig from './auth.config.js';

function load(adminTwoFactor?: string) {
  vi.stubEnv('JWT_ACCESS_SECRET', 'a'.repeat(32));
  vi.stubEnv('JWT_REFRESH_SECRET', 'b'.repeat(32));
  vi.stubEnv('ADMIN_TWO_FACTOR', adminTwoFactor);
  return authConfig().adminTwoFactorRequired;
}

describe('ADMIN_TWO_FACTOR', () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([undefined, '', 'required'])('requires it when set to %j', (value) => {
    expect(load(value)).toBe(true);
  });

  it('is only lifted by the exact word', () => {
    expect(load('optional')).toBe(false);
    for (const typo of ['false', 'off', 'Optional ', 'no'])
      expect(() => load(typo)).toThrow('ADMIN_TWO_FACTOR');
  });
});
