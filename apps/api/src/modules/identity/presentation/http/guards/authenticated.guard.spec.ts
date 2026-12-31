import 'reflect-metadata';
import { UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { AccessTokenGuard } from './access-token.guard.js';
import { AuthenticatedGuard } from './authenticated.guard.js';

function setup() {
  const setHeader = vi.fn();
  const context = {
    switchToHttp: () => ({ getResponse: () => ({ setHeader }) }),
  } as unknown as ExecutionContext;
  const canActivate = vi.fn<AccessTokenGuard['canActivate']>();
  const guard = new AuthenticatedGuard({
    canActivate,
  } as unknown as AccessTokenGuard);
  return { guard, context, canActivate, setHeader };
}

describe('AuthenticatedGuard', () => {
  it('lets a signed-in request through and keeps the response out of caches', async () => {
    const { guard, context, canActivate, setHeader } = setup();
    canActivate.mockResolvedValue(true);
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(canActivate).toHaveBeenCalledExactlyOnceWith(context);
    expect(setHeader).toHaveBeenCalledExactlyOnceWith(
      'Cache-Control',
      'no-store',
    );
  });

  it('keeps a refusal out of caches too', async () => {
    const { guard, context, canActivate, setHeader } = setup();
    canActivate.mockRejectedValue(new UnauthorizedException());
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(setHeader).toHaveBeenCalledExactlyOnceWith(
      'Cache-Control',
      'no-store',
    );
  });
});
