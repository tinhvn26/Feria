import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../platform/database/prisma.service.js';
import type {
  TwoFactorRepository,
  TwoFactorStore,
} from '../../application/ports/two-factor.repository.js';
import type { UserLock } from '../../application/ports/user.repository.js';
import type { TwoFactor } from '../../domain/entities/two-factor.js';
import { lockUser, PrismaUserStore } from './prisma-user.repository.js';

class PrismaTwoFactorStore extends PrismaUserStore implements TwoFactorStore {
  find(userId: string): Promise<TwoFactor | null> {
    return this.db.twoFactor.findUnique({ where: { userId } });
  }

  async saveTwoFactor(twoFactor: TwoFactor): Promise<void> {
    const { userId, ...data } = twoFactor;
    await this.db.twoFactor.upsert({
      where: { userId },
      create: twoFactor,
      update: data,
    });
  }
}

@Injectable()
export class PrismaTwoFactorRepository implements TwoFactorRepository {
  constructor(private readonly prisma: PrismaService) {}

  async transaction<T>(lock: UserLock, work: (store: TwoFactorStore) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      await lockUser(tx, lock);
      return work(new PrismaTwoFactorStore(tx));
    });
  }

  find(userId: string): Promise<TwoFactor | null> {
    return this.prisma.twoFactor.findUnique({ where: { userId } });
  }

  async remove(userId: string): Promise<boolean> {
    const { count } = await this.prisma.twoFactor.deleteMany({ where: { userId } });
    return count === 1;
  }
}
