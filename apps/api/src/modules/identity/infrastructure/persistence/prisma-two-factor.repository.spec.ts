import 'reflect-metadata';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestDatabase, type TestDatabase } from '../../../../../test/support/database.js';
import { PrismaService } from '../../../../platform/database/prisma.service.js';
import { PrismaTwoFactorRepository } from './prisma-two-factor.repository.js';

describe('PrismaTwoFactorRepository', () => {
  let prisma: PrismaService;
  let repository: PrismaTwoFactorRepository;
  let database: TestDatabase;
  const now = new Date();
  const enableInput = {
    userId: 'admin',
    sessionId: 'current',
    sealedSecret: 'sealed',
    step: 100,
    recoveryCodeHashes: ['one', 'two'],
    now,
  };

  beforeAll(async () => {
    database = await createTestDatabase();
    vi.stubEnv('DATABASE_URL', database.url);
    prisma = new PrismaService();
    await prisma.$connect();
    repository = new PrismaTwoFactorRepository(prisma);
  });

  beforeEach(async () => {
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
    expect(await repository.find('admin')).toBeNull();
    expect(await repository.savePending('admin', 'first')).toBe(true);
    expect(await repository.savePending('admin', 'sealed')).toBe(true);
    expect(await repository.find('admin')).toEqual({ sealedSecret: 'sealed', enabledAt: null, recoveryCodesLeft: 0 });
  });

  it('turns on, keeps the current session and signs out the others and any sign-in under way', async () => {
    await repository.savePending('admin', 'sealed');
    expect(await repository.enable(enableInput)).toBe(true);
    expect(await repository.find('admin')).toEqual({ sealedSecret: 'sealed', enabledAt: now, recoveryCodesLeft: 2 });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: 'admin' } })).authVersion).toBe(4);
    const sessions = await prisma.authSession.findMany({ orderBy: { id: 'asc' } });
    expect(sessions).toMatchObject([
      { id: 'current', authVersion: 4, revokedAt: null },
      { id: 'other', revokedAt: now },
    ]);
    expect(await repository.savePending('admin', 'hijack')).toBe(false);
    expect((await repository.find('admin'))?.sealedSecret).toBe('sealed');
  });

  it('changes nothing when the setup was replaced, finished twice or the account was locked', async () => {
    await repository.savePending('admin', 'newer');
    expect(await repository.enable(enableInput)).toBe(false);
    await repository.savePending('admin', 'sealed');
    await prisma.user.update({ where: { id: 'admin' }, data: { status: 'LOCKED' } });
    expect(await repository.enable(enableInput)).toBe(false);
    expect((await repository.find('admin'))?.enabledAt).toBeNull();
    await prisma.user.update({ where: { id: 'admin' }, data: { status: 'ACTIVE' } });
    const results = await Promise.all([repository.enable(enableInput), repository.enable(enableInput)]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: 'admin' } })).authVersion).toBe(4);
  });

  it('spends each step and each recovery code once, also under concurrent sign-ins', async () => {
    await repository.savePending('admin', 'sealed');
    expect(await repository.useStep('admin', 101)).toBe(false);
    await repository.enable(enableInput);
    expect(await repository.useStep('admin', 100)).toBe(false);
    const steps = await Promise.all([1, 2, 3].map(() => repository.useStep('admin', 101)));
    expect(steps.filter(Boolean)).toHaveLength(1);
    expect(await repository.useStep('admin', 99)).toBe(false);

    const codes = await Promise.all([1, 2, 3].map(() => repository.useRecoveryCode('admin', 'one')));
    expect(codes.filter(Boolean)).toHaveLength(1);
    expect(await repository.useRecoveryCode('admin', 'unknown')).toBe(false);
    expect((await repository.find('admin'))?.recoveryCodesLeft).toBe(1);
  });

  it('removes it and says whether there was anything', async () => {
    await repository.savePending('admin', 'sealed');
    expect(await repository.remove('admin')).toBe(true);
    expect(await repository.remove('admin')).toBe(false);
    expect(await repository.find('admin')).toBeNull();
  });

  it('refuses recovery codes on an unfinished setup in the database itself', async () => {
    await repository.savePending('admin', 'sealed');
    await expect(
      prisma.twoFactor.update({ where: { userId: 'admin' }, data: { recoveryCodeHashes: ['x'] } }),
    ).rejects.toThrow();
  });
});
