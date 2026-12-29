import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { PrismaService } from '../../../../platform/database/prisma.service.js';
import { PrismaTwoFactorRepository } from '../../infrastructure/persistence/prisma-two-factor.repository.js';
import { PrismaUserRepository } from '../../infrastructure/persistence/prisma-user.repository.js';

export async function resetTwoFactor(
  prisma: PrismaService,
  email: string,
): Promise<boolean> {
  const user = await new PrismaUserRepository(prisma).findByEmail(
    email.trim().toLowerCase(),
  );
  if (!user) throw new Error('Không có tài khoản nào dùng email này');
  return new PrismaTwoFactorRepository(prisma).remove(user.id);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.length !== 1) {
    throw new Error('Usage: npm run identity:reset-two-factor -- admin@example.com');
  }
  const prisma = new PrismaService();
  try {
    await prisma.$connect();
    console.log(
      (await resetTwoFactor(prisma, args[0]))
        ? 'Đã gỡ xác thực hai lớp. Hãy đăng nhập bằng mật khẩu rồi cài lại ngay.'
        : 'Tài khoản này chưa bật xác thực hai lớp.',
    );
  } finally {
    await prisma.$disconnect();
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main().catch((error: unknown) => {
    console.error(
      error instanceof Error ? error.message : 'Gỡ xác thực hai lớp thất bại',
    );
    process.exitCode = 1;
  });
}
