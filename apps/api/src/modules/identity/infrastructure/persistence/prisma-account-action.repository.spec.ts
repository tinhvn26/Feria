import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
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
import { AccountActionsService } from '../../application/account-actions/account-actions.service.js';
import { EmailAlreadyExistsError } from '../../domain/errors/auth.errors.js';
import { InvalidAccountActionError } from '../../domain/errors/account-actions.errors.js';
import type { AccountActionPurpose } from '../../domain/types/account-action-purpose.type.js';
import { PrismaAccountActionRepository } from './prisma-account-action.repository.js';
import { PrismaUserRepository } from './prisma-user.repository.js';

describe('PrismaAccountActionRepository', () => {
  let prisma: PrismaService;
  let service: AccountActionsService;
  let database: TestDatabase;
  let now: Date;
  const issuedAt = new Date('2026-10-08T10:00:00.000Z');
  const email = 'owner@example.com';
  const wrongCode = 'ZZZZZZZZ';
  const password = 'Quiet-Harbor-71';
  const ids = { next: vi.fn<() => string>() };

  function advance(milliseconds: number) {
    now = new Date(now.getTime() + milliseconds);
  }

  function latestAction(purpose: AccountActionPurpose) {
    return prisma.accountAction.findFirstOrThrow({
      where: { purpose },
      orderBy: { createdAt: 'desc' },
      include: { mails: true },
    });
  }

  /** The mail text is the bare code or link token, see `messages` below. */
  async function mailedToken(purpose: AccountActionPurpose) {
    const action = await latestAction(purpose);
    return action.mails.find(({ to }) => to === action.emailNormalized)!.text;
  }

  function owner() {
    return prisma.user.findUniqueOrThrow({ where: { id: 'user-one' } });
  }

  function openSession() {
    return prisma.authSession.create({
      data: {
        id: randomUUID(),
        userId: 'user-one',
        authVersion: 3,
        refreshTokenHash: randomUUID(),
        expiresAt: new Date(issuedAt.getTime() + 60_000),
      },
    });
  }

  beforeAll(async () => {
    database = await createTestDatabase();
    vi.stubEnv('DATABASE_URL', database.url);
    prisma = new PrismaService();
    await prisma.$connect();
    service = new AccountActionsService(
      new PrismaUserRepository(prisma),
      { hash: async (value) => `hash:${value}`, verify: async () => true },
      new PrismaAccountActionRepository(prisma),
      { resetOtpSecret: 'test-reset-otp-secret-at-least-32-bytes' },
      {
        build: ({ token }) => ({ subject: 'Action', text: token }),
        emailChangeNotice: () => ({ subject: 'Notice', text: 'Notice text' }),
      },
      { hit: async () => 0, clear: async () => undefined },
      ids,
      { now: () => now },
    );
  });

  beforeEach(async () => {
    now = issuedAt;
    ids.next.mockReset().mockImplementation(randomUUID);
    await prisma.identityMail.deleteMany();
    await prisma.user.deleteMany();
    await prisma.user.create({
      data: {
        id: 'user-one',
        fullName: 'Account Owner',
        emailNormalized: email,
        passwordHash: 'original-password-hash',
        authVersion: 3,
      },
    });
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    vi.unstubAllEnvs();
    await database?.drop();
  });

  it('commits the outbox message with its exact account-action issuance', async () => {
    await service.requestPasswordReset(email);
    const action = await latestAction('RESET_PASSWORD');
    const expiresAt = new Date(issuedAt.getTime() + 15 * 60_000);
    expect(action).toMatchObject({
      userId: 'user-one',
      emailNormalized: email,
      authVersion: 3,
      attempts: 0,
      consumedAt: null,
      createdAt: issuedAt,
      expiresAt,
    });
    expect(action.mails).toEqual([
      expect.objectContaining({
        to: email,
        text: expect.stringMatching(/^[2-9A-Z]{8}$/),
        createdAt: issuedAt,
        availableAt: issuedAt,
        expiresAt,
        sentAt: null,
      }),
    ]);
    expect(action.tokenHash).not.toContain(action.mails[0].text);
  });

  it('commits at most five attempts even when requests arrive concurrently', async () => {
    await service.requestPasswordReset(email);
    const code = await mailedToken('RESET_PASSWORD');
    const results = await Promise.allSettled(
      Array.from({ length: 12 }, () =>
        service.resetPassword(email, wrongCode, password),
      ),
    );
    for (const result of results) {
      expect(result).toMatchObject({
        status: 'rejected',
        reason: expect.any(InvalidAccountActionError),
      });
    }
    expect(await latestAction('RESET_PASSWORD')).toMatchObject({
      attempts: 5,
      consumedAt: null,
    });
    await expect(
      service.resetPassword(email, code, password),
    ).rejects.toBeInstanceOf(InvalidAccountActionError);
    expect((await owner()).passwordHash).toBe('original-password-hash');
  });

  it('allows a correct fifth attempt and consumes it once while revoking sessions', async () => {
    await service.requestPasswordReset(email);
    const code = await mailedToken('RESET_PASSWORD');
    const session = await openSession();
    for (let index = 0; index < 4; index++) {
      await expect(
        service.resetPassword(email, wrongCode, password),
      ).rejects.toBeInstanceOf(InvalidAccountActionError);
    }
    advance(1000);
    await service.resetPassword(email, code, password);
    const action = await latestAction('RESET_PASSWORD');
    expect(action).toMatchObject({ attempts: 5, consumedAt: now });
    expect(action.mails).toEqual([
      expect.objectContaining({
        text: '',
        sentAt: null,
        lockedUntil: null,
        expiresAt: now,
        lastError: 'ACCOUNT_ACTION_UNAVAILABLE',
      }),
    ]);
    expect(await owner()).toMatchObject({
      passwordHash: `hash:${password}`,
      authVersion: 4,
      updatedAt: now,
    });
    expect(
      await prisma.authSession.findUniqueOrThrow({ where: { id: session.id } }),
    ).toMatchObject({ revokedAt: now });
    await expect(
      service.resetPassword(email, code, 'Another-Harbor-72'),
    ).rejects.toBeInstanceOf(InvalidAccountActionError);
    expect((await owner()).passwordHash).toBe(`hash:${password}`);
  });

  it('lets only one of two simultaneous uses of a link through', async () => {
    await service.requestVerification(email);
    const token = await mailedToken('VERIFY_EMAIL');
    const results = await Promise.allSettled([
      service.verifyEmail(token),
      service.verifyEmail(token),
    ]);
    expect(results.map(({ status }) => status).sort()).toEqual([
      'fulfilled',
      'rejected',
    ]);
  });

  it('replaces the old code after cooldown and starts a fresh attempt budget', async () => {
    await service.requestPasswordReset(email);
    const old = await latestAction('RESET_PASSWORD');
    const oldCode = old.mails[0].text;
    await expect(
      service.resetPassword(email, wrongCode, password),
    ).rejects.toBeInstanceOf(InvalidAccountActionError);
    advance(60_000);
    await service.requestPasswordReset(email);
    const replacement = await latestAction('RESET_PASSWORD');
    expect(replacement.id).not.toBe(old.id);
    expect(replacement).toMatchObject({ attempts: 0, consumedAt: null });
    expect(replacement.mails[0]).toMatchObject({
      text: expect.stringMatching(/^[2-9A-Z]{8}$/),
      sentAt: null,
    });
    expect(
      await prisma.accountAction.findUniqueOrThrow({
        where: { id: old.id },
        include: { mails: true },
      }),
    ).toMatchObject({
      attempts: 1,
      consumedAt: now,
      mails: [{ text: '', sentAt: null, lockedUntil: null, expiresAt: now }],
    });
    await expect(
      service.resetPassword(email, oldCode, password),
    ).rejects.toBeInstanceOf(InvalidAccountActionError);
    expect(await latestAction('RESET_PASSWORD')).toMatchObject({ attempts: 1 });
  });

  it('rolls back old-mail cancellation when a replacement issuance fails to commit', async () => {
    await service.requestPasswordReset(email);
    const before = await latestAction('RESET_PASSWORD');
    advance(60_000);
    ids.next.mockReturnValue(before.id);
    await expect(service.requestPasswordReset(email)).rejects.toThrow();
    expect(await latestAction('RESET_PASSWORD')).toEqual(before);
    expect(await prisma.accountAction.count()).toBe(1);
  });

  it('retires the unsent verification message when its action is consumed', async () => {
    await service.requestVerification(email);
    const token = await mailedToken('VERIFY_EMAIL');
    advance(1000);
    await service.verifyEmail(token);
    expect(await owner()).toMatchObject({
      emailVerifiedAt: now,
      authVersion: 3,
      updatedAt: now,
    });
    expect((await latestAction('VERIFY_EMAIL')).mails).toEqual([
      expect.objectContaining({
        text: '',
        sentAt: null,
        lockedUntil: null,
        expiresAt: now,
      }),
    ]);
  });

  it('changes and verifies the confirmed email once while preserving profile data and revoking credentials', async () => {
    await prisma.user.update({
      where: { id: 'user-one' },
      data: {
        phoneNumber: '+84901234567',
        emailVerifiedAt: new Date('2020-01-01T00:00:00.000Z'),
      },
    });
    const profile = await prisma.userProfile.create({
      data: { userId: 'user-one', avatarUrl: 'https://example.com/avatar.png' },
    });
    const session = await openSession();
    await service.requestEmailChange(
      'user-one',
      'confirmed@example.com',
      password,
    );
    await service.requestPasswordReset(email);
    const token = await mailedToken('CHANGE_EMAIL');
    advance(1000);
    await service.confirmEmailChange(token);
    expect(await owner()).toMatchObject({
      emailNormalized: 'confirmed@example.com',
      emailVerifiedAt: now,
      phoneNumber: '+84901234567',
      passwordHash: 'original-password-hash',
      authVersion: 4,
      updatedAt: now,
    });
    expect(
      await prisma.userProfile.findUniqueOrThrow({
        where: { userId: 'user-one' },
      }),
    ).toEqual(profile);
    expect(
      await prisma.authSession.findUniqueOrThrow({ where: { id: session.id } }),
    ).toMatchObject({ revokedAt: now });
    expect(
      await prisma.accountAction.count({ where: { consumedAt: null } }),
    ).toBe(0);
    expect(
      await prisma.identityMail.findMany({ where: { text: { not: '' } } }),
    ).toEqual([
      expect.objectContaining({
        to: email,
        text: 'Notice text',
        expiresAt: new Date(issuedAt.getTime() + 24 * 60 * 60_000),
      }),
    ]);
    await expect(service.confirmEmailChange(token)).rejects.toBeInstanceOf(
      InvalidAccountActionError,
    );
  });

  it.each([null, issuedAt])(
    'keeps an email reserved for its account, deleted at %s',
    async (deletedAt) => {
      await prisma.user.create({
        data: {
          id: 'user-two',
          fullName: 'Another Owner',
          emailNormalized: 'taken@example.com',
          passwordHash: 'another-password-hash',
          deletedAt,
        },
      });
      await expect(
        service.requestEmailChange('user-one', 'taken@example.com', password),
      ).rejects.toBeInstanceOf(EmailAlreadyExistsError);
      expect(await prisma.accountAction.count()).toBe(0);
      expect(await prisma.identityMail.count()).toBe(0);
    },
  );

  it('does not cancel another action purpose when issuing a replacement reset code', async () => {
    await service.requestVerification(email);
    const verification = await latestAction('VERIFY_EMAIL');
    await service.requestPasswordReset(email);
    advance(60_000);
    await service.requestPasswordReset(email);
    expect(await latestAction('VERIFY_EMAIL')).toEqual(verification);
    expect(await prisma.accountAction.count()).toBe(3);
  });

  it('does not replace the current action or its budget inside the cooldown', async () => {
    await service.requestPasswordReset(email);
    await expect(
      service.resetPassword(email, wrongCode, password),
    ).rejects.toBeInstanceOf(InvalidAccountActionError);
    const before = await latestAction('RESET_PASSWORD');
    advance(59_999);
    await service.requestPasswordReset(email);
    expect(await latestAction('RESET_PASSWORD')).toEqual(before);
    expect(before).toMatchObject({ attempts: 1, consumedAt: null });
    expect(await prisma.accountAction.count()).toBe(1);
    expect(await prisma.identityMail.count()).toBe(1);
  });

  it.each([
    { status: 'LOCKED' },
    { deletedAt: issuedAt },
    { authVersion: 4 },
    { emailNormalized: 'changed@example.com' },
  ])(
    'does not spend attempts for unavailable or changed credentials %j',
    async (change) => {
      await service.requestPasswordReset(email);
      const code = await mailedToken('RESET_PASSWORD');
      await prisma.user.update({ where: { id: 'user-one' }, data: change });
      await expect(
        service.resetPassword(email, code, password),
      ).rejects.toBeInstanceOf(InvalidAccountActionError);
      expect(await latestAction('RESET_PASSWORD')).toMatchObject({
        attempts: 0,
        consumedAt: null,
      });
    },
  );

  it.each([{ expiresAt: issuedAt }, { consumedAt: issuedAt }])(
    'rejects expired and consumed codes %j',
    async (change) => {
      await service.requestPasswordReset(email);
      const { id, mails } = await latestAction('RESET_PASSWORD');
      await prisma.accountAction.update({ where: { id }, data: change });
      await expect(
        service.resetPassword(email, mails[0].text, password),
      ).rejects.toBeInstanceOf(InvalidAccountActionError);
      expect(await latestAction('RESET_PASSWORD')).toMatchObject({
        attempts: 0,
      });
    },
  );

  it('does not accept a link issued for another purpose', async () => {
    await service.requestVerification(email);
    const token = await mailedToken('VERIFY_EMAIL');
    await expect(service.confirmEmailChange(token)).rejects.toBeInstanceOf(
      InvalidAccountActionError,
    );
    expect(await latestAction('VERIFY_EMAIL')).toMatchObject({
      consumedAt: null,
    });
    expect(await owner()).toMatchObject({
      emailNormalized: email,
      authVersion: 3,
    });
  });

  it('does not charge another account or change profile metadata during a check', async () => {
    await service.requestPasswordReset(email);
    const updatedAt = new Date('2020-01-02T03:04:05.000Z');
    await prisma.user.update({
      where: { id: 'user-one' },
      data: { updatedAt },
    });
    await expect(
      service.resetPassword('other@example.com', wrongCode, password),
    ).rejects.toBeInstanceOf(InvalidAccountActionError);
    expect(await latestAction('RESET_PASSWORD')).toMatchObject({ attempts: 0 });
    await expect(
      service.resetPassword(email, wrongCode, password),
    ).rejects.toBeInstanceOf(InvalidAccountActionError);
    expect(await latestAction('RESET_PASSWORD')).toMatchObject({ attempts: 1 });
    expect(await owner()).toMatchObject({ updatedAt, authVersion: 3 });
  });
});
