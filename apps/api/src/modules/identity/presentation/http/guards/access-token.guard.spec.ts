import 'reflect-metadata';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import type {
  TokenIssuer,
  TokenSubject,
} from '../../../application/ports/token-issuer.js';
import type {
  SessionRecord,
  SessionRepository,
} from '../../../application/ports/session.repository.js';
import { AllowWithoutTwoFactor } from '../decorators/allow-without-two-factor.decorator.js';
import { AccessTokenGuard } from './access-token.guard.js';

function record(overrides: Partial<SessionRecord> = {}): SessionRecord {
  return {
    session: {
      id: 'session',
      userId: 'user',
      authVersion: 0,
      refreshTokenHash: 'hash',
      createdAt: new Date(),
      lastUsedAt: new Date(),
      expiresAt: new Date(Date.now() + 60000),
      revokedAt: null,
    },
    account: {
      status: 'ACTIVE',
      deletedAt: null,
      authVersion: 0,
      role: 'CUSTOMER',
    },
    twoFactorEnabled: false,
    ...overrides,
  };
}

class ShopRoutes {}
@AllowWithoutTwoFactor()
class OwnAccountRoutes {}

function setup(
  authorization?: string | string[],
  { adminTwoFactorRequired = true, routes = ShopRoutes } = {},
) {
  const verifyAccessToken =
    vi.fn<(token: string) => Promise<TokenSubject | null>>();
  const find = vi.fn<SessionRepository['find']>();
  const sessions: SessionRepository = {
    find,
    transaction: vi.fn(),
    revoke: vi.fn(),
    listActive: vi.fn(),
  };
  const issuer: TokenIssuer = {
    issue: vi.fn(),
    verifyRefreshToken: vi.fn(),
    verifyAccessToken,
  };
  const request: {
    headers: { authorization?: string | string[] };
    userId?: string;
    sessionId?: string;
    role?: string;
  } = { headers: { authorization } };
  const context = {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => () => undefined,
    getClass: () => routes,
  } as unknown as ExecutionContext;

  return {
    guard: new AccessTokenGuard(
      issuer,
      sessions,
      { adminTwoFactorRequired } as ConstructorParameters<
        typeof AccessTokenGuard
      >[2],
      new Reflector(),
    ),
    context,
    request,
    verifyAccessToken,
    find,
  };
}

describe('AccessTokenGuard', () => {
  it.each([
    undefined,
    '',
    'Bearer',
    'Bearer ',
    'Basic access-token',
    'Bearer access-token extra',
    ['Bearer first', 'Bearer second'],
  ])('rejects malformed Authorization header %j', async (header) => {
    const { guard, context, request, verifyAccessToken } = setup(header);

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(verifyAccessToken).not.toHaveBeenCalled();
    expect(request.userId).toBeUndefined();
  });

  it('rejects a token that cannot be verified', async () => {
    const { guard, context, request, verifyAccessToken } =
      setup('Bearer bad-token');
    verifyAccessToken.mockResolvedValue(null);

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(verifyAccessToken).toHaveBeenCalledWith('bad-token');
    expect(request.userId).toBeUndefined();
  });

  it('sets the authenticated subject from a verified token', async () => {
    const { guard, context, request, verifyAccessToken, find } =
      setup('bearer valid-token');
    verifyAccessToken.mockResolvedValue({
      userId: 'authenticated-user',
      sessionId: 'current-session',
    });
    find.mockResolvedValue(
      record({
        account: { ...record().account, role: 'ADMIN' },
        twoFactorEnabled: true,
      }),
    );

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.userId).toBe('authenticated-user');
    expect(request.sessionId).toBe('current-session');
    expect(request.role).toBe('ADMIN');
    expect(verifyAccessToken).toHaveBeenCalledWith('valid-token');
    expect(find).toHaveBeenCalledWith('current-session', 'authenticated-user');
  });

  it.each([
    ['an admin without two-factor sign-in', 'ADMIN', false, {}, false],
    ['an admin with it', 'ADMIN', true, {}, true],
    ['an admin without it on their own account', 'ADMIN', false, { routes: OwnAccountRoutes }, true],
    ['an admin without it where it is optional', 'ADMIN', false, { adminTwoFactorRequired: false }, true],
    ['a customer', 'CUSTOMER', false, {}, true],
  ] as const)('decides on %s', async (_who, role, twoFactorEnabled, options, allowed) => {
    const { guard, context, request, verifyAccessToken, find } = setup(
      'Bearer valid-token',
      options,
    );
    verifyAccessToken.mockResolvedValue({ userId: 'user', sessionId: 'session' });
    find.mockResolvedValue(
      record({ account: { ...record().account, role }, twoFactorEnabled }),
    );
    if (allowed) {
      await expect(guard.canActivate(context)).resolves.toBe(true);
      expect(request.role).toBe(role);
      return;
    }
    const refusal = await guard.canActivate(context).catch((error: unknown) => error);
    expect(refusal).toBeInstanceOf(ForbiddenException);
    expect((refusal as ForbiddenException).getResponse()).toMatchObject({
      statusCode: 403,
      code: 'TWO_FACTOR_SETUP_REQUIRED',
    });
    expect(request.role).toBeUndefined();
  });

  it.each([
    ['the session is gone', null],
    ['the session was revoked', { session: { ...record().session, revokedAt: new Date() } }],
    ['the session expired', { session: { ...record().session, expiresAt: new Date(0) } }],
    ['the account was locked', { account: { ...record().account, status: 'LOCKED' as const } }],
    ['the credentials changed', { account: { ...record().account, authVersion: 1 } }],
  ])('rejects valid JWTs when %s', async (_reason, overrides) => {
    const { guard, context, request, verifyAccessToken, find } =
      setup('Bearer valid-token');
    verifyAccessToken.mockResolvedValue({
      userId: 'user',
      sessionId: 'session',
    });
    find.mockResolvedValue(overrides && record(overrides));
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(request.userId).toBeUndefined();
  });
});
