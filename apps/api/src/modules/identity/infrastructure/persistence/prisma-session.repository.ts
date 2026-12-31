import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../platform/database/generated/client.js';
import { PrismaService } from '../../../../platform/database/prisma.service.js';
import type {
  SessionLock,
  SessionRecord,
  SessionRepository,
  SessionStore,
} from '../../application/ports/session.repository.js';
import type { AuthSession } from '../../domain/entities/auth-session.js';
import { InvalidRefreshTokenError } from '../../domain/errors/auth.errors.js';
import { isUserRole, USER_ROLES } from '../../domain/types/user-role.type.js';
import type { UserStatus } from '../../domain/types/user-status.type.js';
import { lockUser, PrismaUserStore } from './prisma-user.repository.js';

class PrismaSessionStore extends PrismaUserStore implements SessionStore {
  find(sessionId: string, userId: string): Promise<SessionRecord | null> {
    return findSession(this.db, sessionId, userId);
  }

  async create(session: AuthSession): Promise<void> {
    await this.db.authSession.create({ data: session });
  }

  async saveSession(session: AuthSession, expectedRefreshTokenHash: string): Promise<void> {
    const { count } = await this.db.authSession.updateMany({
      where: {
        id: session.id,
        refreshTokenHash: expectedRefreshTokenHash,
        revokedAt: null,
      },
      data: {
        refreshTokenHash: session.refreshTokenHash,
        lastUsedAt: session.lastUsedAt,
        revokedAt: session.revokedAt,
      },
    });
    if (count !== 1) throw new InvalidRefreshTokenError();
  }
}

@Injectable()
export class PrismaSessionRepository implements SessionRepository {
  constructor(private readonly prisma: PrismaService) {}

  async transaction<T>(lock: SessionLock, work: (store: SessionStore) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      if ('sessionId' in lock)
        await tx.$executeRaw`
          UPDATE "AuthSession" SET "authVersion" = "authVersion"
          WHERE "id" = ${lock.sessionId}
        `;
      else await lockUser(tx, lock);
      return work(new PrismaSessionStore(tx));
    });
  }

  find(sessionId: string, userId: string): Promise<SessionRecord | null> {
    return findSession(this.prisma, sessionId, userId);
  }

  async revoke(sessionId: string, userId: string, now: Date): Promise<void> {
    await this.prisma.authSession.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: now },
    });
  }

  async listActive(userId: string, now: Date): Promise<AuthSession[]> {
    const user = await this.prisma.user.findFirst({
      where: {
        id: userId,
        status: 'ACTIVE',
        deletedAt: null,
        role: { in: [...USER_ROLES] },
      },
      select: { authVersion: true },
    });
    if (!user) return [];
    return this.prisma.authSession.findMany({
      where: {
        userId,
        authVersion: user.authVersion,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      orderBy: [{ lastUsedAt: 'desc' }, { id: 'asc' }],
    });
  }
}

async function findSession(
  db: Prisma.TransactionClient,
  sessionId: string,
  userId: string,
): Promise<SessionRecord | null> {
  const result = await db.authSession.findFirst({
    where: { id: sessionId, userId },
    include: {
      user: {
        select: {
          status: true,
          deletedAt: true,
          authVersion: true,
          role: true,
          twoFactor: { select: { enabledAt: true } },
        },
      },
    },
  });
  if (!result) return null;
  const { user, ...session } = result;
  const { twoFactor, role, status, ...account } = user;
  if (!isUserRole(role)) return null;
  return {
    session,
    account: { ...account, role, status: status as UserStatus },
    twoFactorEnabled: Boolean(twoFactor?.enabledAt),
  };
}
