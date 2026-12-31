import 'reflect-metadata';
import { createHash, randomUUID } from 'node:crypto';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  createTestDatabase,
  type TestDatabase,
} from '../../../../../test/support/database.js';
import { PrismaService } from '../../../../platform/database/prisma.service.js';
import { AuthService } from '../../application/auth/auth.service.js';
import type { TokenSubject } from '../../application/ports/token-issuer.js';
import {
  InvalidCredentialsError,
  InvalidRefreshTokenError,
} from '../../domain/errors/auth.errors.js';
import { PrismaSessionRepository } from './prisma-session.repository.js';
import { PrismaUserRepository } from './prisma-user.repository.js';

describe('PrismaSessionRepository', () => {
  let prisma: PrismaService;
  let repository: PrismaSessionRepository;
  let service: AuthService;
  let database: TestDatabase;
  let now: Date;
  const signedInAt = new Date('2026-10-08T10:00:00.000Z');
  const deadline = new Date('2026-10-15T10:00:00.000Z');
  const issued = new Map<string, TokenSubject>();
  /** Runs between the password check and the opening of the session. */
  const duringSignIn = vi.fn<() => Promise<void>>();
  /** Runs between the first check of a refresh and the rotation. */
  const duringRefresh = vi.fn<() => Promise<void>>();

  function login(email = 'first@example.com') {
    return service.login({ email, password: 'password' });
  }

  function sessionOf(refreshToken: string) {
    return prisma.authSession.findUniqueOrThrow({
      where: { id: issued.get(refreshToken)!.sessionId },
    });
  }

  async function expectRefused(refreshToken: string) {
    await expect(service.refresh(refreshToken)).rejects.toBeInstanceOf(
      InvalidRefreshTokenError,
    );
  }

  beforeAll(async () => {
    database = await createTestDatabase();
    vi.stubEnv('DATABASE_URL', database.url);
    prisma = new PrismaService();
    await prisma.$connect();
    repository = new PrismaSessionRepository(prisma);
    service = new AuthService(
      new PrismaUserRepository(prisma),
      { hash: async (value) => value, verify: async () => true },
      {
        issue: async (userId, sessionId) => {
          await duringRefresh();
          const refreshToken = randomUUID();
          issued.set(refreshToken, { userId, sessionId });
          return {
            accessToken: 'access',
            refreshToken,
            tokenType: 'Bearer',
            expiresIn: 900,
          };
        },
        verifyAccessToken: async () => null,
        verifyRefreshToken: async (token) => issued.get(token) ?? null,
      },
      repository,
      { requestVerification: async () => undefined },
      { error: () => undefined },
      { hit: async () => 0, clear: async () => undefined },
      { checkSignIn: () => duringSignIn() },
      { next: randomUUID },
      { now: () => now },
    );
  });

  beforeEach(async () => {
    now = signedInAt;
    issued.clear();
    duringSignIn.mockReset().mockResolvedValue(undefined);
    duringRefresh.mockReset().mockResolvedValue(undefined);
    await prisma.user.deleteMany();
    await prisma.user.createMany({
      data: [
        {
          id: 'user-one',
          fullName: 'First User',
          emailNormalized: 'first@example.com',
          passwordHash: 'hash',
          authVersion: 3,
        },
        {
          id: 'user-two',
          fullName: 'Second User',
          emailNormalized: 'second@example.com',
          passwordHash: 'hash',
          authVersion: 0,
        },
      ],
    });
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    vi.unstubAllEnvs();
    await database?.drop();
  });

  it('opens a session without touching the profile update timestamp', async () => {
    const updatedAt = new Date('2020-01-02T03:04:05.000Z');
    await prisma.user.update({
      where: { id: 'user-one' },
      data: { updatedAt },
    });
    const { refreshToken } = await login();
    expect(await sessionOf(refreshToken)).toEqual({
      id: issued.get(refreshToken)!.sessionId,
      userId: 'user-one',
      authVersion: 3,
      refreshTokenHash: createHash('sha256').update(refreshToken).digest('hex'),
      createdAt: signedInAt,
      lastUsedAt: signedInAt,
      expiresAt: deadline,
      revokedAt: null,
    });
    expect(
      await prisma.user.findUniqueOrThrow({ where: { id: 'user-one' } }),
    ).toMatchObject({ updatedAt, authVersion: 3 });
  });

  it.each([{ status: 'LOCKED' }, { deletedAt: signedInAt }, { authVersion: 4 }])(
    'opens no session when the account changes during sign-in %j',
    async (change) => {
      duringSignIn.mockImplementation(async () => {
        await prisma.user.update({ where: { id: 'user-one' }, data: change });
      });
      await expect(login()).rejects.toBeInstanceOf(InvalidCredentialsError);
      expect(await prisma.authSession.count()).toBe(0);
    },
  );

  it('rotates once, preserves absolute expiry, and revokes upon old-token replay', async () => {
    const first = await login();
    now = new Date(signedInAt.getTime() + 60_000);
    const second = await service.refresh(first.refreshToken);
    expect(await sessionOf(first.refreshToken)).toMatchObject({
      refreshTokenHash: createHash('sha256')
        .update(second.refreshToken)
        .digest('hex'),
      createdAt: signedInAt,
      lastUsedAt: now,
      expiresAt: deadline,
      revokedAt: null,
    });
    now = new Date(signedInAt.getTime() + 120_000);
    await expectRefused(first.refreshToken);
    expect(await sessionOf(first.refreshToken)).toMatchObject({
      revokedAt: now,
    });
    await expectRefused(second.refreshToken);
  });

  it('allows only one concurrent refresh and revokes the replayed session', async () => {
    const { refreshToken } = await login();
    const other = await login();
    const results = await Promise.allSettled([
      service.refresh(refreshToken),
      service.refresh(refreshToken),
    ]);
    expect(results.map(({ status }) => status).sort()).toEqual([
      'fulfilled',
      'rejected',
    ]);
    expect((await sessionOf(refreshToken)).revokedAt).toEqual(now);
    expect((await sessionOf(other.refreshToken)).revokedAt).toBeNull();
  });

  it.each([{ status: 'LOCKED' }, { deletedAt: signedInAt }, { authVersion: 4 }])(
    'refuses to refresh once the account changed %j',
    async (change) => {
      const { refreshToken } = await login();
      const before = await sessionOf(refreshToken);
      await prisma.user.update({ where: { id: 'user-one' }, data: change });
      await expectRefused(refreshToken);
      expect(await sessionOf(refreshToken)).toEqual(before);
    },
  );

  it('refuses to refresh from the exact deadline on', async () => {
    const { refreshToken } = await login();
    now = deadline;
    await expectRefused(refreshToken);
  });

  it('revokes the session when the account changes during a refresh', async () => {
    const { refreshToken } = await login();
    const before = await sessionOf(refreshToken);
    duringRefresh.mockImplementation(async () => {
      await prisma.user.update({
        where: { id: 'user-one' },
        data: { status: 'LOCKED' },
      });
    });
    await expectRefused(refreshToken);
    expect(await sessionOf(refreshToken)).toEqual({ ...before, revokedAt: now });
  });

  it('never rotates or revokes the session of another owner', async () => {
    const { refreshToken } = await login();
    const before = await sessionOf(refreshToken);
    issued.set('foreign', { userId: 'user-two', sessionId: before.id });
    await expectRefused('foreign');
    await service.logout('user-two', before.id);
    expect(await sessionOf(refreshToken)).toEqual(before);
    await service.logout('user-one', before.id);
    expect((await sessionOf(refreshToken)).revokedAt).toEqual(now);
    await expectRefused(refreshToken);
  });

  it('revokes all own sessions and invalidates a login verified before logout-all', async () => {
    const own = [await login(), await login()];
    const other = await login('second@example.com');
    duringSignIn.mockImplementationOnce(() => service.logoutAll('user-one'));
    await expect(login()).rejects.toBeInstanceOf(InvalidCredentialsError);
    for (const { refreshToken } of own) {
      expect((await sessionOf(refreshToken)).revokedAt).toEqual(now);
    }
    expect(await service.listSessions('user-one', '')).toEqual([]);
    expect((await sessionOf(other.refreshToken)).revokedAt).toBeNull();
    const fresh = await login();
    expect(await sessionOf(fresh.refreshToken)).toMatchObject({
      authVersion: 4,
    });
  });

  it('reads the live state of the account with its session', async () => {
    const { refreshToken } = await login();
    const session = await sessionOf(refreshToken);
    const account = {
      status: 'ACTIVE',
      deletedAt: null,
      authVersion: 3,
      role: 'CUSTOMER',
    };
    expect(await repository.find(session.id, 'user-one')).toEqual({
      session,
      account,
      twoFactorEnabled: false,
    });
    await prisma.user.update({
      where: { id: 'user-one' },
      data: {
        role: 'ADMIN',
        status: 'LOCKED',
        authVersion: 4,
        twoFactor: { create: { sealedSecret: 'sealed', enabledAt: now } },
      },
    });
    expect(await repository.find(session.id, 'user-one')).toEqual({
      session,
      account: { ...account, role: 'ADMIN', status: 'LOCKED', authVersion: 4 },
      twoFactorEnabled: true,
    });
    expect(await repository.find(session.id, 'user-two')).toBeNull();
  });

  it('lists the latest used first, without revoked, expired and stale-version sessions', async () => {
    const session = (id: string, overrides: object = {}) => ({
      id,
      userId: 'user-one',
      authVersion: 3,
      refreshTokenHash: id,
      createdAt: now,
      lastUsedAt: now,
      expiresAt: deadline,
      ...overrides,
    });
    await prisma.authSession.createMany({
      data: [
        session('older', { lastUsedAt: new Date(now.getTime() - 1) }),
        session('active'),
        session('revoked', { revokedAt: now }),
        session('expired', { expiresAt: now }),
        session('stale', { authVersion: 2 }),
        session('foreign', { userId: 'user-two', authVersion: 0 }),
      ],
    });
    expect(
      (await service.listSessions('user-one', 'older')).map((entry) => [
        entry.id,
        entry.current,
      ]),
    ).toEqual([
      ['active', false],
      ['older', true],
    ]);
  });
});
