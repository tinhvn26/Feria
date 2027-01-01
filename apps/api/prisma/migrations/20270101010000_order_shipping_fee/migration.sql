-- AlterTable
ALTER TABLE "Order" ADD COLUMN "shippingFeeAmount" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "Order" ADD CHECK ("shippingFeeAmount" >= 0);
