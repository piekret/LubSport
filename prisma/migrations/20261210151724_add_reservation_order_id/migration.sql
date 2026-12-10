-- AlterTable
ALTER TABLE "Reservation" ADD COLUMN "orderId" TEXT;

-- CreateIndex
CREATE INDEX "Reservation_orderId_idx" ON "Reservation"("orderId");
