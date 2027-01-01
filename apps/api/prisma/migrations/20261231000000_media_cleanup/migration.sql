-- AlterTable
ALTER TABLE "MediaAsset" ADD COLUMN "unusedSince" TIMESTAMP(3);

-- Orders keep a copy of the photo's URL. Record that use, so the cleanup leaves the photos of old orders alone.
INSERT INTO "MediaUsage" ("assetId", "kind", "resourceId")
SELECT DISTINCT asset."id", 'ORDER', line."orderId"
FROM "OrderLine" line
JOIN "MediaAsset" asset
  ON asset."id" = substring(line."imageUrl" from '/media/assets/([0-9a-f-]{36})/(?:original|thumbnail)$')
 AND asset."status" = 'READY';
