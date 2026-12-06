import "server-only";
import { randomUUID } from "node:crypto";
import type { Prisma, SheetSyncJob } from "../../generated/prisma/client";
import { getDatabase } from "../db";
import { sheetsSettings } from "./config";
import {
  sendToSheet,
  SheetSyncError,
  type SheetTransport,
  type SheetMessage,
} from "./transport";

export const sheetRecordSelect = {
  id: true,
  reference: true,
  fullName: true,
  email: true,
  phone: true,
  linkedInUrl: true,
  portfolioUrl: true,
  institutionName: true,
  facultyName: true,
  degreeName: true,
  specialization: true,
  graduationYear: true,
  gpa: true,
  otherPosition: true,
  referralOther: true,
  emailVerifiedAt: true,
  deletedAt: true,
  createdAt: true,
  event: { select: { name: true } },
  district: { select: { label: true } },
  academicYear: { select: { label: true } },
  referralSource: { select: { label: true } },
  firstPreference: { select: { position: { select: { label: true } } } },
  positions: { select: { position: { select: { label: true } } } },
  opportunities: { select: { opportunity: { select: { label: true } } } },
  consent: {
    select: {
      accurate: true,
      updates: true,
      privacyAgreed: true,
      privacyVersion: true,
      recordedAt: true,
    },
  },
} satisfies Prisma.RegistrationSelect;
type SheetRecord = Prisma.RegistrationGetPayload<{
  select: typeof sheetRecordSelect;
}>;
export function sheetMessage(
  job: Pick<SheetSyncJob, "registrationId" | "revision">,
  record: SheetRecord | null,
): SheetMessage {
  const base = { id: job.registrationId, revision: job.revision };
  if (!record || record.deletedAt)
    return { ...base, operation: "delete", cells: [] };
  const yesNo = (value: boolean | undefined) =>
    value === undefined ? "" : value ? "Yes" : "No";
  return {
    ...base,
    operation: "upsert",
    cells: [
      record.id,
      record.reference,
      record.event.name,
      record.createdAt.toISOString(),
      record.fullName,
      record.email,
      record.phone,
      record.district.label,
      record.linkedInUrl || "",
      record.portfolioUrl || "",
      record.institutionName,
      record.facultyName,
      record.degreeName,
      record.specialization || "",
      record.academicYear.label,
      String(record.graduationYear),
      record.gpa?.toString() || "",
      record.positions
        .map((p) => p.position.label)
        .sort()
        .join("; "),
      record.otherPosition || "",
      record.firstPreference.position.label,
      record.opportunities
        .map((o) => o.opportunity.label)
        .sort()
        .join("; "),
      record.referralSource.label,
      record.referralOther || "",
      yesNo(record.consent?.accurate),
      yesNo(record.consent?.updates),
      yesNo(record.consent?.privacyAgreed),
      record.consent?.privacyVersion || "",
      record.consent?.recordedAt.toISOString() || "",
      record.emailVerifiedAt?.toISOString() || "",
      new Date().toISOString(),
    ],
  };
}
export async function runSheetsWorker(
  options: {
    maxJobs?: number;
    jobIds?: string[];
    transport?: SheetTransport;
  } = {},
) {
  if (
    (options.maxJobs !== undefined &&
      (!Number.isInteger(options.maxJobs) ||
        options.maxJobs < 1 ||
        options.maxJobs > 3)) ||
    (options.jobIds !== undefined &&
      (options.jobIds.length < 1 ||
        options.jobIds.length > 100 ||
        options.jobIds.some(
          (id) =>
            !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(
              id,
            ),
        )))
  )
    throw new SheetSyncError("INVALID_OPTIONS");
  const settings = sheetsSettings();
  if (!settings) return { disabled: true, processed: 0, synced: 0, failed: 0 };
  const db = getDatabase();
  const result = { disabled: false, processed: 0, synced: 0, failed: 0 };
  const ids = options.jobIds || [];
  // Keep each run bounded, including when a caller sends an invalid limit.
  const max = Math.max(1, Math.min(3, Math.floor(options.maxJobs || 3)));
  for (let i = 0; i < max; i++) {
    const lease = randomUUID();
    const jobs = await db.$queryRaw<SheetSyncJob[]>`
      UPDATE "SheetSyncJob" SET "state"='PROCESSING', "leaseToken"=${lease}, "lockedAt"=CURRENT_TIMESTAMP,
        "attempts"="attempts"+1, "updatedAt"=CURRENT_TIMESTAMP
      WHERE "registrationId"=(SELECT "registrationId" FROM "SheetSyncJob"
        WHERE (("state"='PENDING' AND "availableAt"<=CURRENT_TIMESTAMP) OR
          ("state"='PROCESSING' AND "lockedAt"<CURRENT_TIMESTAMP-INTERVAL '2 minutes'))
          AND (${ids.length === 0} OR "registrationId"=ANY(${ids}::text[]))
        ORDER BY "availableAt", "registrationId" FOR UPDATE SKIP LOCKED LIMIT 1)
      RETURNING *`;
    const job = jobs[0];
    if (!job) break;
    result.processed++;
    const where = {
      registrationId: job.registrationId,
      revision: job.revision,
      leaseToken: lease,
      state: "PROCESSING",
    };
    try {
      const record = await db.registration.findUnique({
        where: { id: job.registrationId },
        select: sheetRecordSelect,
      });
      await (options.transport || sendToSheet)(
        sheetMessage(job, record),
        settings,
      );
      const updated = await db.sheetSyncJob.updateMany({
        where,
        data: {
          state: "SYNCED",
          syncedAt: new Date(),
          lastErrorCode: null,
          lockedAt: null,
          leaseToken: null,
        },
      });
      result.synced += updated.count;
    } catch (error) {
      const code =
        error instanceof SheetSyncError ? error.code : "SYNC_UNAVAILABLE";
      await db.sheetSyncJob.updateMany({
        where,
        data: {
          state: job.attempts >= 8 ? "FAILED" : "PENDING",
          availableAt: new Date(
            Date.now() +
              Math.min(86400, 60 * 2 ** Math.min(job.attempts, 10)) * 1000,
          ),
          lastErrorCode: code,
          lockedAt: null,
          leaseToken: null,
        },
      });
      result.failed++;
    }
  }
  return result;
}
