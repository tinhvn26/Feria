import 'reflect-metadata';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestDatabase, type TestDatabase } from '../../../../../test/support/database.js';
import { PrismaService } from '../../../../platform/database/prisma.service.js';
import { TwoFactorService } from '../../application/two-factor/two-factor.service.js';
import {
  InvalidTwoFactorCodeError,
  TwoFactorAlreadyEnabledError,
  TwoFactorNotSetUpError,
} from '../../domain/errors/two-factor.errors.js';
import { totpCode } from '../../domain/policies/totp.policy.js';
import { PrismaTwoFactorRepository } from './prisma-two-factor.repository.js';
import { PrismaUserRepository } from './prisma-user.repository.js';

describe('PrismaTwoFactorRepository', () => {
  let prisma: PrismaService;
  let repository: PrismaTwoFactorRepository;
  let service: TwoFactorService;
  let database: TestDatabase;
  let now: Date;
  const setUpAt = new Date('2026-12-26T00:00:00.000Z');

  function admin() {
    return prisma.user.findUniqueOrThrow({ where: { id: 'admin' } });
  }

  function saved() {
    return prisma.twoFactor.findUniqueOrThrow({ where: { userId: 'admin' } });
  }

  async function code(sealedSecret?: string) {
    const sealed = sealedSecret ?? (await saved()).sealedSecret;
    return totpCode(Buffer.from(sealed, 'hex'), Math.floor(now.getTime() / 30_000));
  }

  async function turnOn() {
    await service.begin('admin', 'password');
    return service.enable('admin', 'current', await code());
  }

  function statuses(results: PromiseSettledResult<unknown>[]) {
    return results.map(({ status }) => status).sort();
  }

  beforeAll(async () => {
    database = await createTestDatabase();
    vi.stubEnv('DATABASE_URL', database.url);
    prisma = new PrismaService();
    await prisma.$connect();
    repository = new PrismaTwoFactorRepository(prisma);
    service = new TwoFactorService(
      new PrismaUserRepository(prisma),
      { hash: async (value) => value, verify: async () => true },
      { hit: async () => 0, clear: async () => undefined },
      repository,
      {
        seal: (secret) => secret.toString('hex'),
        open: (sealed) => Buffer.from(sealed, 'hex'),
      },
      { requiredForAdmins: true },
      { now: () => now },
    );
  });

  beforeEach(async () => {
    now = setUpAt;
    await prisma.user.deleteMany();
    await prisma.user.create({
      data: { id: 'admin', fullName: 'Admin', emailNormalized: 'admin@example.com', passwordHash: 'hash', role: 'ADMIN', authVersion: 3 },
    });
    await prisma.authSession.createMany({
      data: ['current', 'other'].map((id) => ({
        id,
        userId: 'admin',
        authVersion: 3,
        refreshTokenHash: id,
        expiresAt: new Date(now.getTime() + 60_000),
      })),
    });
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    vi.unstubAllEnvs();
    await database?.drop();
  });

  it('keeps one unfinished setup, the latest', async () => {
    await service.begin('admin', 'password');
    const first = await saved();
    await service.begin('admin', 'password');
    const latest = await saved();
    expect(latest).toEqual({ ...first, sealedSecret: latest.sealedSecret, enabledAt: null, lastUsedStep: 0, recoveryCodeHashes: [] });
    expect(latest.sealedSecret).not.toBe(first.sealedSecret);
    await expect(service.enable('admin', 'current', await code(first.sealedSecret))).rejects.toBeInstanceOf(InvalidTwoFactorCodeError);
    expect(await saved()).toEqual(latest);
  });

  it('turns on, keeps the current session and signs out the others and any sign-in under way', async () => {
    await turnOn();
    expect(await saved()).toMatchObject({ enabledAt: now, lastUsedStep: now.getTime() / 30_000 });
    expect(await service.status('admin')).toEqual({ enabled: true, setupRequired: false, recoveryCodesLeft: 10 });
    expect((await admin()).authVersion).toBe(4);
    expect(await prisma.authSession.findMany({ orderBy: { id: 'asc' } })).toMatchObject([
      { id: 'current', authVersion: 4, revokedAt: null },
      { id: 'other', revokedAt: now },
    ]);
  });

  it('never replaces the secret once it is on', async () => {
    await turnOn();
    const before = await saved();
    await expect(service.begin('admin', 'password')).rejects.toBeInstanceOf(TwoFactorAlreadyEnabledError);
    expect(await saved()).toEqual(before);
  });

  it('changes nothing when the account was locked', async () => {
    await service.begin('admin', 'password');
    const before = await saved();
    await prisma.user.update({ where: { id: 'admin' }, data: { status: 'LOCKED' } });
    await expect(service.enable('admin', 'current', await code())).rejects.toBeInstanceOf(TwoFactorNotSetUpError);
    expect(await saved()).toEqual(before);
    expect((await admin()).authVersion).toBe(3);
    expect(await prisma.authSession.count({ where: { revokedAt: null } })).toBe(2);
  });

  it('turns on once when the first code is sent twice', async () => {
    await service.begin('admin', 'password');
    const first = await code();
    const results = await Promise.allSettled([1, 2].map(() => service.enable('admin', 'current', first)));
    expect(statuses(results)).toEqual(['fulfilled', 'rejected']);
    expect((await admin()).authVersion).toBe(4);
  });

  it('spends each app code once, also under concurrent sign-ins', async () => {
    await turnOn();
    const setupCode = await code();
    await expect(service.checkSignIn('admin', setupCode)).rejects.toBeInstanceOf(InvalidTwoFactorCodeError);
    now = new Date(setUpAt.getTime() + 60_000);
    const current = await code();
    const results = await Promise.allSettled([1, 2, 3].map(() => service.checkSignIn('admin', current)));
    expect(statuses(results)).toEqual(['fulfilled', 'rejected', 'rejected']);
    now = new Date(setUpAt.getTime() + 30_000);
    await expect(service.checkSignIn('admin', await code())).rejects.toBeInstanceOf(InvalidTwoFactorCodeError);
    expect((await saved()).lastUsedStep).toBe((setUpAt.getTime() + 60_000) / 30_000);
  });

  it('spends each recovery code once, also under concurrent sign-ins', async () => {
    const [first, second] = await turnOn();
    const results = await Promise.allSettled([1, 2, 3].map(() => service.checkSignIn('admin', first)));
    expect(statuses(results)).toEqual(['fulfilled', 'rejected', 'rejected']);
    await expect(service.checkSignIn('admin', '2222-2222-2222-2222')).rejects.toBeInstanceOf(InvalidTwoFactorCodeError);
    expect((await service.status('admin')).recoveryCodesLeft).toBe(9);
    await service.checkSignIn('admin', second);
    expect((await service.status('admin')).recoveryCodesLeft).toBe(8);
  });

  it('turns off with a recovery code and then asks for nothing', async () => {
    const [recoveryCode] = await turnOn();
    await service.disable('admin', 'password', recoveryCode);
    expect(await service.status('admin')).toEqual({ enabled: false, setupRequired: true, recoveryCodesLeft: 0 });
    await expect(service.checkSignIn('admin', undefined)).resolves.toBeUndefined();
  });

  it('removes it and says whether there was anything', async () => {
    await service.begin('admin', 'password');
    expect(await repository.remove('admin')).toBe(true);
    expect(await repository.remove('admin')).toBe(false);
    expect(await repository.find('admin')).toBeNull();
  });

  it('refuses recovery codes on an unfinished setup in the database itself', async () => {
    await service.begin('admin', 'password');
    await expect(
      prisma.twoFactor.update({ where: { userId: 'admin' }, data: { recoveryCodeHashes: ['x'] } }),
    ).rejects.toThrow();
  });
});
