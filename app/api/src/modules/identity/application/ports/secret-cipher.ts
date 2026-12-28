export const SECRET_CIPHER = Symbol('SECRET_CIPHER');

export interface SecretCipher {
  seal(secret: Buffer, userId: string): string;
  open(sealed: string, userId: string): Buffer | null;
}
