-- AlterTable
ALTER TABLE "Event" ADD COLUMN "clientId" TEXT;

-- AlterTable
ALTER TABLE "Lock" ADD COLUMN "lastSeenAt" DATETIME;

-- CreateIndex
CREATE UNIQUE INDEX "Event_lockId_clientId_key" ON "Event"("lockId", "clientId");


-- AlterTable
ALTER TABLE "Facility" ADD COLUMN "planChangedAt" DATETIME;
