import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from 'node:crypto';
import authConfig from '../../../../config/auth.config.js';
import type { SecretCipher } from '../../application/ports/secret-cipher.js';

const PREFIX = 'v1:';
const IV_BYTES = 12;
const TAG_BYTES = 16;

/** AES-256-GCM. The key is derived from JWT_REFRESH_SECRET, so changing that makes old secrets unreadable. */
@Injectable()
export class AesSecretCipher implements SecretCipher {
  private readonly logger = new Logger(AesSecretCipher.name);
  private readonly key: Buffer;

  constructor(
    @Inject(authConfig.KEY)
    config: ConfigType<typeof authConfig>,
  ) {
    this.key = Buffer.from(
      hkdfSync('sha256', config.refreshTokenSecret, '', 'marketplace:two-factor-secret:v1', 32),
    );
  }

  seal(secret: Buffer, userId: string): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv, { authTagLength: TAG_BYTES });
    cipher.setAAD(Buffer.from(userId));
    const sealed = Buffer.concat([cipher.update(secret), cipher.final()]);
    return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), sealed]).toString('base64url');
  }

  open(sealed: string, userId: string): Buffer | null {
    try {
      if (!sealed.startsWith(PREFIX)) throw new Error('Unknown format');
      const bytes = Buffer.from(sealed.slice(PREFIX.length), 'base64url');
      const decipher = createDecipheriv('aes-256-gcm', this.key, bytes.subarray(0, IV_BYTES), {
        authTagLength: TAG_BYTES,
      });
      decipher.setAAD(Buffer.from(userId));
      decipher.setAuthTag(bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
      return Buffer.concat([decipher.update(bytes.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]);
    } catch {
      this.logger.error('A two-factor secret cannot be read. Was JWT_REFRESH_SECRET changed?');
      return null;
    }
  }
}
