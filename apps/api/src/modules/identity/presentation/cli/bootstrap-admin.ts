import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { PrismaService } from '../../../../platform/database/prisma.service.js';
import {
  BootstrapAdminService,
  type BootstrapAdminResult,
} from '../../application/users/bootstrap-admin.service.js';
import { FirstAdminAccountService } from '../../application/users/first-admin-account.service.js';
import { PrismaUserRepository } from '../../infrastructure/persistence/prisma-user.repository.js';
import { ScryptPasswordHasher } from '../../infrastructure/security/scrypt-password.hasher.js';

/** With a password, creates the account first when nobody uses the email. */
export async function bootstrapAdmin(
  prisma: PrismaService,
  email: string,
  password?: string,
): Promise<BootstrapAdminResult> {
  const users = new PrismaUserRepository(prisma);
  const clock = { now: () => new Date() };
  if (password !== undefined)
    await new FirstAdminAccountService(
      users,
      new ScryptPasswordHasher(),
      { next: randomUUID },
      clock,
    ).createIfMissing(email, password);
  return new BootstrapAdminService(users, clock).run(email);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const email = args[0] ?? process.env.ADMIN_EMAIL;
  const password = args.length > 0 ? undefined : process.env.ADMIN_PASSWORD;
  if (args.length > 1 || !email || (args.length === 0 && !password)) {
    throw new Error(
      'Điền ADMIN_EMAIL và ADMIN_PASSWORD trong .env, hoặc đưa email của một tài khoản đã có:\n' +
        'npm run identity:bootstrap-admin -- existing-user@example.com',
    );
  }
  const prisma = new PrismaService();
  try {
    await prisma.$connect();
    const result = await bootstrapAdmin(prisma, email, password);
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
