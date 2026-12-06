CREATE TABLE "SheetSyncJob" (
  "registrationId" TEXT PRIMARY KEY,
  "eventId" TEXT NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 1 CHECK ("revision" > 0),
  "state" TEXT NOT NULL DEFAULT 'PENDING' CHECK ("state" IN ('PENDING', 'PROCESSING', 'SYNCED', 'FAILED')),
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "availableAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lockedAt" TIMESTAMPTZ(3),
  "leaseToken" TEXT,
  "syncedAt" TIMESTAMPTZ(3),
  "lastErrorCode" TEXT,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "SheetSyncJob_state_availableAt_idx" ON "SheetSyncJob"("state", "availableAt");
CREATE INDEX "SheetSyncJob_eventId_state_idx" ON "SheetSyncJob"("eventId", "state");
ALTER TABLE "SheetSyncJob" ENABLE ROW LEVEL SECURITY;

-- New submissions acknowledge the updated provider notice. Existing consent stays unchanged.
UPDATE "EventEdition" SET "privacyVersion"='industrial-week-2027-v2'
WHERE "privacyVersion"='career-fair-2027-v1';
