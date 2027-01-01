-- AlterTable
ALTER TABLE "Order" ADD COLUMN "returnReason" TEXT,
ADD COLUMN "returnedAt" TIMESTAMP(3);

ALTER TABLE "Order" DROP CONSTRAINT "Order_status_check";
ALTER TABLE "Order" ADD CHECK ("status" IN ('PLACED','CONFIRMED','SHIPPED','DELIVERED','CANCELLED','RETURNED'));
ALTER TABLE "Order" ADD CHECK (length("returnReason") BETWEEN 1 AND 200);
ALTER TABLE "Order" ADD CHECK (("status" = 'RETURNED') = ("returnedAt" IS NOT NULL AND "returnReason" IS NOT NULL));

ALTER TABLE "InventoryReservation" DROP CONSTRAINT "InventoryReservation_status_check";
ALTER TABLE "InventoryReservation" ADD CHECK ("status" IN ('ACTIVE','ALLOCATED','SHIPPED','RETURNED','RELEASED','EXPIRED'));

ALTER TABLE "InventoryMovement" DROP CONSTRAINT "InventoryMovement_type_check";
ALTER TABLE "InventoryMovement" ADD CHECK ("type" IN ('RECEIPT','ADJUSTMENT','TRANSFER_OUT','TRANSFER_IN','RESERVE','RELEASE','EXPIRE','SHIP','RETURN'));
