-- CreateTable
CREATE TABLE "Voucher" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "value" INTEGER NOT NULL,
    "maxDiscountAmount" INTEGER,
    "minGoodsAmount" INTEGER NOT NULL DEFAULT 0,
    "quantity" INTEGER NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "stoppedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Voucher_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Voucher" ADD CHECK ("code" ~ '^[A-Z0-9]{3,20}$');
-- COALESCE: a CHECK that comes out NULL would let the row in.
ALTER TABLE "Voucher" ADD CHECK (
    ("type" = 'AMOUNT' AND "value" > 0 AND "maxDiscountAmount" IS NULL)
    OR ("type" = 'PERCENT' AND "value" BETWEEN 1 AND 100 AND COALESCE("maxDiscountAmount", 0) > 0)
);
ALTER TABLE "Voucher" ADD CHECK ("minGoodsAmount" >= 0);
ALTER TABLE "Voucher" ADD CHECK ("quantity" > 0);
ALTER TABLE "Voucher" ADD CHECK ("endsAt" > "startsAt");

-- CreateIndex
CREATE UNIQUE INDEX "Voucher_shopId_code_key" ON "Voucher"("shopId", "code");

-- CreateIndex
CREATE INDEX "Voucher_shopId_createdAt_idx" ON "Voucher"("shopId", "createdAt");

-- AddForeignKey
ALTER TABLE "Voucher" ADD CONSTRAINT "Voucher_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AlterTable
ALTER TABLE "Order" ADD COLUMN "discountAmount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "voucherId" TEXT,
ADD COLUMN "voucherCode" TEXT;

ALTER TABLE "Order" ADD CHECK ("discountAmount" BETWEEN 0 AND "subtotalAmount");
ALTER TABLE "Order" ADD CHECK ("commissionAmount" <= "subtotalAmount" - "discountAmount");
ALTER TABLE "Order" ADD CHECK (("voucherId" IS NULL) = ("voucherCode" IS NULL));
ALTER TABLE "Order" ADD CHECK ("voucherId" IS NOT NULL OR "discountAmount" = 0);

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_voucherId_fkey" FOREIGN KEY ("voucherId") REFERENCES "Voucher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- One use per buyer; a cancelled or returned order gives the use back. It also counts a voucher's uses.
CREATE UNIQUE INDEX "Order_voucherId_buyerId_used_key" ON "Order"("voucherId", "buyerId")
WHERE "voucherId" IS NOT NULL AND "status" NOT IN ('CANCELLED', 'RETURNED');
