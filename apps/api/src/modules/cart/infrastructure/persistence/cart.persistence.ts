import type { Prisma } from '../../../../platform/database/generated/client.js';

export async function removeCartLines(
  tx: Prisma.TransactionClient,
  userId: string,
  variantIds: readonly string[],
): Promise<void> {
  await tx.cartItem.deleteMany({
    where: { userId, variantId: { in: [...variantIds] } },
  });
}
