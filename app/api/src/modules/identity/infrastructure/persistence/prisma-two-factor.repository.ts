import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../platform/database/prisma.service.js';
import type {
  TwoFactor,
  TwoFactorRepository,
} from '../../application/ports/two-factor.repository.js';
import { revokeUserCredentials } from './user-credentials.js';

@Injectable()
export class PrismaTwoFactorRepository implements TwoFactorRepository {
  constructor(private readonly prisma: PrismaService) {}

  async find(userId: string): Promise<TwoFactor | null> {
    const row = await this.prisma.twoFactor.findUnique({ where: { userId } });
    return (
      row && {
        sealedSecret: row.sealedSecret,
        enabledAt: row.enabledAt,
        recoveryCodesLeft: row.recoveryCodeHashes.length,
      }
    );
  }

  async savePending(userId: string, sealedSecret: string): Promise<boolean> {
    // One statement, so a setup finished at the same moment is never overwritten.
    const saved = await this.prisma.$executeRaw`
      INSERT INTO "TwoFactor" ("userId", "sealedSecret") VALUES (${userId}, ${sealedSecret})
      ON CONFLICT ("userId") DO UPDATE SET "sealedSecret" = EXCLUDED."sealedSecret"
        WHERE "TwoFactor"."enabledAt" IS NULL
    `;
    return saved === 1;
  }

  enable(input: Parameters<TwoFactorRepository['enable']>[0]): Promise<boolean> {
    const { userId, sessionId, sealedSecret, step, recoveryCodeHashes, now } = input;
    return this.prisma.$transaction(async (tx) => {
      const enabled = await tx.twoFactor.updateMany({
        where: {
          userId,
          sealedSecret,
          enabledAt: null,
          user: { status: 'ACTIVE', deletedAt: null },
        },
        data: { enabledAt: now, lastUsedStep: step, recoveryCodeHashes },
      });
      if (enabled.count !== 1) return false;
      // The new version also refuses a sign-in that only checked the password so far.
      const { authVersion } = await tx.user.update({
        where: { id: userId },
        data: { authVersion: { increment: 1 } },
        select: { authVersion: true },
      });
      await tx.authSession.updateMany({
        where: { id: sessionId, userId, revokedAt: null },
        data: { authVersion },
      });
      await revokeUserCredentials(tx, userId, now, sessionId);
      return true;
    });
  }

  async useStep(userId: string, step: number): Promise<boolean> {
    const { count } = await this.prisma.twoFactor.updateMany({
      where: { userId, enabledAt: { not: null }, lastUsedStep: { lt: step } },
      data: { lastUsedStep: step },
    });
    return count === 1;
  }

  async useRecoveryCode(userId: string, codeHash: string): Promise<boolean> {
    const used = await this.prisma.$executeRaw`
      UPDATE "TwoFactor" SET "recoveryCodeHashes" = array_remove("recoveryCodeHashes", ${codeHash})
      WHERE "userId" = ${userId} AND ${codeHash} = ANY("recoveryCodeHashes")
    `;
    return used === 1;
  }

  async remove(userId: string): Promise<boolean> {
    const { count } = await this.prisma.twoFactor.deleteMany({ where: { userId } });
    return count === 1;
  }
}
