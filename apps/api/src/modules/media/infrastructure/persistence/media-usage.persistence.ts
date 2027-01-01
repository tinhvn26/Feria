import type { Prisma } from '../../../../platform/database/generated/client.js';

type Database = Prisma.TransactionClient;

export async function bindMediaUsages(
  tx: Database,
  input: {
    assetIds: readonly string[];
    shopId: string | null;
    kind: string;
    resourceId: string;
  },
): Promise<boolean> {
  const ids = [...new Set(input.assetIds)];
  if (ids.length) {
    // A write, not a count: it locks the photos, so the cleanup cannot delete one meanwhile.
    const { count } = await tx.mediaAsset.updateMany({
      where: { id: { in: ids }, status: 'READY', shopId: input.shopId },
      data: { unusedSince: null },
    });
    if (count !== ids.length) return false;
  }
  await releaseMediaUsages(tx, input.kind, [input.resourceId]);
  if (ids.length)
    await tx.mediaUsage.createMany({
      data: ids.map((assetId) => ({
        assetId,
        kind: input.kind,
        resourceId: input.resourceId,
      })),
    });
  return true;
}

const STORED_PHOTO =
  /\/media\/assets\/([0-9a-f-]{36})\/(?:original|thumbnail)$/;

/** For records that keep a photo's URL. Skips URLs of other sites and photos already deleted. */
export async function holdMediaUrls(
  tx: Database,
  input: {
    urls: readonly (string | null)[];
    kind: string;
    resourceId: string;
  },
): Promise<void> {
  const ids = input.urls.flatMap(
    (url) => STORED_PHOTO.exec(url ?? '')?.[1] ?? [],
  );
  if (!ids.length) return;
  const assets = await tx.mediaAsset.findMany({
    where: { id: { in: ids }, status: 'READY' },
    select: { id: true },
  });
  await tx.mediaUsage.createMany({
    data: assets.map(({ id }) => ({
      assetId: id,
      kind: input.kind,
      resourceId: input.resourceId,
    })),
  });
}

export async function releaseMediaUsages(
  tx: Database,
  kind: string,
  resourceIds: readonly string[],
): Promise<void> {
  if (resourceIds.length)
    await tx.mediaUsage.deleteMany({
      where: { kind, resourceId: { in: [...resourceIds] } },
    });
}
