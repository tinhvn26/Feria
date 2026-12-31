import { Injectable } from '@nestjs/common';
import {
  Prisma,
  type AccountAction as PrismaAccountAction,
  type User as PrismaUser,
} from '../../../../platform/database/generated/client.js';
import { PrismaService } from '../../../../platform/database/prisma.service.js';
import type {
  AccountActionLock,
  AccountActionMail,
  AccountActionRepository,
  AccountActionStore,
} from '../../application/ports/account-action.repository.js';
import type { AccountAction } from '../../domain/entities/account-action.js';
import { InvalidAccountActionError } from '../../domain/errors/account-actions.errors.js';
import type { AccountActionPurpose } from '../../domain/types/account-action-purpose.type.js';
import { lockUser, PrismaUserStore, toDomainUser } from './prisma-user.repository.js';
import { retireActionMail } from './user-credentials.js';

class PrismaAccountActionStore extends PrismaUserStore implements AccountActionStore {
  async isEmailTaken(emailNormalized: string): Promise<boolean> {
    const existing = await this.db.user.findUnique({
      where: { emailNormalized },
      select: { id: true },
    });
    return existing !== null;
  }

  async findByTokenHash(tokenHash: string): Promise<AccountAction | null> {
    const action = await this.db.accountAction.findUnique({
      where: { tokenHash },
      include: { user: true },
    });
    return action && toDomainAction(action);
  }

  async findLatest(userId: string, purpose: AccountActionPurpose): Promise<AccountAction | null> {
    const action = await this.db.accountAction.findFirst({
      where: { userId, purpose },
      orderBy: { createdAt: 'desc' },
      include: { user: true },
    });
    return action && toDomainAction(action);
  }

  async create(action: AccountAction, mails: readonly AccountActionMail[]): Promise<void> {
    const { user, ...data } = action;
    await this.db.accountAction.create({ data: { ...data, userId: user.id } });
    await this.db.identityMail.createMany({
      data: mails.map((mail) => ({
        ...mail,
        actionId: action.id,
        createdAt: action.createdAt,
        availableAt: action.createdAt,
      })),
    });
  }

  async recordAttempt(action: AccountAction): Promise<void> {
    const { count } = await this.db.accountAction.updateMany({
      where: { id: action.id, consumedAt: null, attempts: action.attempts },
      data: { attempts: action.attempts + 1 },
    });
    if (count !== 1) throw new InvalidAccountActionError();
  }

  async consume(actionId: string, now: Date): Promise<void> {
    const { count } = await this.db.accountAction.updateMany({
      where: { id: actionId, consumedAt: null },
      data: { consumedAt: now },
    });
    if (count !== 1) throw new InvalidAccountActionError();
    await retireActionMail(this.db, Prisma.sql`a."id" = ${actionId}`, now);
  }

  async retire(userId: string, purpose: AccountActionPurpose, now: Date): Promise<void> {
    await retireActionMail(
      this.db,
      Prisma.sql`a."userId" = ${userId} AND a."purpose" = ${purpose}`,
      now,
    );
    await this.db.accountAction.updateMany({
      where: { userId, purpose, consumedAt: null },
      data: { consumedAt: now },
    });
  }
}

@Injectable()
export class PrismaAccountActionRepository implements AccountActionRepository {
  constructor(private readonly prisma: PrismaService) {}

  async transaction<T>(lock: AccountActionLock, work: (store: AccountActionStore) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      if ('tokenHash' in lock)
        await tx.$executeRaw`
          UPDATE "AccountAction" SET "attempts" = "attempts"
          WHERE "tokenHash" = ${lock.tokenHash}
        `;
      else await lockUser(tx, lock);
      return work(new PrismaAccountActionStore(tx));
    });
  }
}

function toDomainAction(action: PrismaAccountAction & { user: PrismaUser }): AccountAction {
  return {
    id: action.id,
    user: toDomainUser(action.user),
    purpose: action.purpose as AccountActionPurpose,
    tokenHash: action.tokenHash,
    emailNormalized: action.emailNormalized,
    authVersion: action.authVersion,
    attempts: action.attempts,
    createdAt: action.createdAt,
    expiresAt: action.expiresAt,
    consumedAt: action.consumedAt,
  };
}
