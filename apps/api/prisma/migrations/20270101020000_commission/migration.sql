-- AlterTable
ALTER TABLE "Order" ADD COLUMN "commissionAmount" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "Order" ADD CHECK ("commissionAmount" BETWEEN 0 AND "subtotalAmount");

-- CreateTable
CREATE TABLE "CommissionPayment" (
    "shopId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "collectedBy" TEXT NOT NULL,
    "collectedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CommissionPayment_pkey" PRIMARY KEY ("shopId","month")
);

ALTER TABLE "CommissionPayment" ADD CHECK ("month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');
ALTER TABLE "CommissionPayment" ADD CHECK ("amount" > 0);

-- AddForeignKey
ALTER TABLE "CommissionPayment" ADD CONSTRAINT "CommissionPayment_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommissionPayment" ADD CONSTRAINT "CommissionPayment_collectedBy_fkey" FOREIGN KEY ("collectedBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
