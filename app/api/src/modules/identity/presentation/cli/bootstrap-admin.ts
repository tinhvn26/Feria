import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { PrismaService } from '../../../../platform/database/prisma.service.js';
import {
  BootstrapAdminService,
  type BootstrapAdminResult,
} from '../../application/users/bootstrap-admin.service.js';
import { PrismaUserRepository } from '../../infrastructure/persistence/prisma-user.repository.js';

export function bootstrapAdmin(
  prisma: PrismaService,
  email: string,
): Promise<BootstrapAdminResult> {
  return new BootstrapAdminService(new PrismaUserRepository(prisma), {
    now: () => new Date(),
  }).run(email);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.length !== 1) {
    throw new Error(
      'Usage: npm run identity:bootstrap-admin -- existing-user@example.com',
    );
  }
  const prisma = new PrismaService();
  try {
    await prisma.$connect();
    const result = await bootstrapAdmin(prisma, args[0]);
    console.log(
      result.alreadyAdmin
        ? `Tài khoản ${result.email} đã là quản trị viên đang hoạt động.`
        : `Tài khoản ${result.email} đã trở thành quản trị viên đầu tiên. Hãy đăng nhập lại để dùng vai trò mới.`,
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
      error instanceof Error ? error.message : 'Khởi tạo quản trị viên thất bại',
    );
    process.exitCode = 1;
  });
}
