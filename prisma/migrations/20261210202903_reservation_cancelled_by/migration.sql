-- AlterTable
ALTER TABLE "Reservation" ADD COLUMN "cancelledBy" TEXT;

-- Przed tą migracją `refund` ustawiało tylko odwołanie przez mieszkańca; resztę odwołań zrobiła szkoła.
UPDATE "Reservation" SET "cancelledBy" = 'MIESZKANIEC' WHERE "status" = 'ANULOWANA' AND "refund" IS NOT NULL AND "cancelledBy" IS NULL;
UPDATE "Reservation" SET "cancelledBy" = 'SZKOLA' WHERE "status" = 'ANULOWANA' AND "cancelledBy" IS NULL;
