ALTER TABLE "Registration" ADD COLUMN "deletedAt" TIMESTAMPTZ(3), ADD COLUMN "deletedById" TEXT;
ALTER TABLE "CandidateVerification" ADD COLUMN "revokedAt" TIMESTAMPTZ(3);
DROP INDEX "Registration_eventId_email_key";
CREATE UNIQUE INDEX "Registration_active_event_email_key" ON "Registration"("eventId", "email") WHERE "deletedAt" IS NULL;
CREATE INDEX "Registration_eventId_email_idx" ON "Registration"("eventId", "email");
CREATE INDEX "Registration_eventId_deletedAt_createdAt_idx" ON "Registration"("eventId", "deletedAt", "createdAt");
