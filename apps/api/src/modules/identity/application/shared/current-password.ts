import type { User } from '../../domain/entities/user.js';
import { TooManyPasswordAttemptsError } from '../../domain/errors/users.errors.js';
import type { LoginAttemptLimiter } from '../ports/login-attempt-limiter.js';
import type { PasswordHasher } from '../ports/password-hasher.js';

const ATTEMPTS = 10;
const WINDOW_MS = 15 * 60_000;

export async function verifyCurrentPassword(
  passwords: PasswordHasher,
  attempts: LoginAttemptLimiter,
  user: User,
  currentPassword: string,
): Promise<boolean> {
  const waitSeconds = await attempts.hit(user.id, ATTEMPTS, WINDOW_MS);
  if (waitSeconds > 0) throw new TooManyPasswordAttemptsError(waitSeconds);
  if (!(await passwords.verify(currentPassword, user.passwordHash)))
    return false;
  await attempts.clear(user.id);
  return true;
}
