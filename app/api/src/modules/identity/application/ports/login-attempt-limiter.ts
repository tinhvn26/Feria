export const LOGIN_ATTEMPT_LIMITER = Symbol('LOGIN_ATTEMPT_LIMITER');

export interface LoginAttemptLimiter {
  hit(account: string, limit: number, windowMs: number): Promise<number>;
  clear(account: string): Promise<void>;
}
