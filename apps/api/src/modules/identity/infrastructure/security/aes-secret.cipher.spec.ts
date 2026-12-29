import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AesSecretCipher } from './aes-secret.cipher.js';

const config = (refreshTokenSecret: string) =>
  ({ refreshTokenSecret }) as ConstructorParameters<typeof AesSecretCipher>[0];
const cipher = new AesSecretCipher(config('a'.repeat(32)));
const secret = Buffer.from('12345678901234567890');

describe('AesSecretCipher', () => {
  afterEach(() => vi.restoreAllMocks());

  it('opens what it sealed and never seals the same way twice', () => {
    const sealed = cipher.seal(secret, 'user');
    expect(cipher.open(sealed, 'user')).toEqual(secret);
    expect(cipher.seal(secret, 'user')).not.toBe(sealed);
    expect(sealed).not.toContain(secret.toString('base64url'));
  });

  it('opens nothing for another user, another key or changed text, and says so in the log', () => {
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const sealed = cipher.seal(secret, 'user');
    const flipped = sealed.slice(0, -1) + (sealed.endsWith('A') ? 'B' : 'A');
    expect(cipher.open(sealed, 'other')).toBeNull();
    expect(new AesSecretCipher(config('b'.repeat(32))).open(sealed, 'user')).toBeNull();
    for (const broken of [flipped, '', 'v1:', 'v1:AAAA', sealed.slice(3)])
      expect(cipher.open(broken, 'user')).toBeNull();
    expect(error).toHaveBeenCalled();
    for (const [message] of error.mock.calls) expect(message).not.toContain(sealed.slice(3, 20));
  });
});
