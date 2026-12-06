import "server-only";
import { z } from "zod";
import { getDatabase } from "../db";
import { requireAdmin } from "../auth/permissions";
import { AppError } from "../http/errors";
import { queueSheetSync } from "./queue";
import { sheetsSettings } from "./config";
import { sheetStates } from "../../shared/sheets";
export function sheetConfiguration() {
  try {
    return sheetsSettings() ? "ready" : "disabled";
  } catch {
    return "invalid";
  }
}
export const sheetListSchema = z
  .object({
    page: z.coerce.number().int().min(1).max(100000).default(1),
    state: z.enum(sheetStates).optional(),
    eventId: z
      .string()
      .regex(/^[A-Za-z0-9_-]{1,120}$/)
      .optional(),
  })
  .strict();
export const sheetActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("retry"), id: z.uuid() }).strict(),
  z.object({ action: z.literal("sync-now"), id: z.uuid() }).strict(),
  z
    .object({
      action: z.literal("backfill"),
      eventId: z.string().regex(/^[A-Za-z0-9_-]{1,120}$/),
      cursor: z.uuid().optional(),
    })
    .strict(),
]);
export async function getSheetSyncStatus(headers: Headers, input: unknown) {
  const actor = await requireAdmin(headers, "sheets:read");
  const parsed = sheetListSchema.safeParse(input);
  if (!parsed.success)
    throw new AppError("INVALID_REQUEST", 400, "Check the sheet sync filters.");
  const filters = parsed.data,
    db = getDatabase();
  const where = { eventId: filters.eventId, state: filters.state };
  const [data, events] = await Promise.all([
    db.$transaction(
      async (tx) => {
        const total = await tx.sheetSyncJob.count({ where });
        const totalPages = Math.max(1, Math.ceil(total / 25));
        const page = Math.min(totalPages, filters.page);
        const rows = await tx.sheetSyncJob.findMany({
          where,
          orderBy: [{ updatedAt: "desc" }, { registrationId: "asc" }],
          skip: (page - 1) * 25,
          take: 25,
        });
        const records = await tx.registration.findMany({
          where: { id: { in: rows.map((r) => r.registrationId) } },
          select: { id: true, reference: true, fullName: true, email: true },
        });
        return {
          total,
          page,
          totalPages,
          rows: rows.map((row) => ({
            id: row.registrationId,
            reference:
              records.find((r) => r.id === row.registrationId)?.reference ||
              "Permanently deleted record",
            exists: records.some((r) => r.id === row.registrationId),
            fullName:
              records.find((r) => r.id === row.registrationId)?.fullName ||
              null,
            email:
              records.find((r) => r.id === row.registrationId)?.email || null,
            state: row.state,
            revision: row.revision,
            attempts: row.attempts,
            syncedAt: row.syncedAt?.toISOString() || null,
            availableAt: row.availableAt.toISOString(),
            errorCode: row.lastErrorCode
              ? "Delivery needs another attempt. Check the script deployment and configuration."
              : null,
          })),
        };
      },
      { isolationLevel: "RepeatableRead", timeout: 20000, maxWait: 10000 },
    ),
    db.eventEdition.findMany({
      select: { id: true, name: true },
      orderBy: { year: "desc" },
    }),
  ]);
  return {
    ...data,
    events,
    configuration: sheetConfiguration(),
    superAdmin: actor.role === "SUPER_ADMIN",
  };
}
export async function changeSheetSync(headers: Headers, input: unknown) {
  // Authenticate before examining IDs or consulting configuration.
  await requireAdmin(headers, "sheets:retry");
  const parsed = sheetActionSchema.safeParse(input);
  if (!parsed.success)
    throw new AppError("INVALID_REQUEST", 400, "Check the sheet sync action.");
  if (sheetConfiguration() !== "ready")
    throw new AppError(
      "UNAVAILABLE",
      503,
      "Google Sheets sync is not enabled and configured.",
    );
  const data = parsed.data;
  const actor = await requireAdmin(
    headers,
    data.action === "backfill" ? "sheets:backfill" : "sheets:retry",
  );
  return getDatabase().$transaction(
    async (tx) => {
      if (data.action === "retry" || data.action === "sync-now") {
        // Use the same lock order as lifecycle changes: registration, then sync job.
        await tx.$queryRaw`SELECT "id" FROM "Registration" WHERE "id"=${data.id} FOR UPDATE`;
        const record = await tx.registration.findUnique({
          where: { id: data.id },
          select: { eventId: true },
        });
        const job = await tx.sheetSyncJob.findUnique({
          where: { registrationId: data.id },
        });
        if (!job && (!record || data.action === "retry"))
          throw new AppError(
            "INVALID_REQUEST",
            404,
            "This sync job was not found.",
          );
        // Do not interrupt an in-flight delivery, nor reset pending work's backoff repeatedly.
        if (data.action === "retry" && job?.state !== "FAILED")
          throw new AppError(
            "CONFLICT",
            409,
            "Only failed jobs need a manual retry. Refresh the sync status.",
          );
        if (
          job?.state === "PROCESSING" &&
          job.lockedAt &&
          job.lockedAt.getTime() > Date.now() - 120000
        )
          throw new AppError(
            "CONFLICT",
            409,
            "This record is already syncing. Refresh its status in a moment.",
          );
        const eventId = record?.eventId || job!.eventId;
        const queued = await queueSheetSync(tx, data.id, eventId);
        await tx.auditEvent.create({
          data: {
            actorId: actor.userId,
            targetId: data.id,
            action:
              data.action === "sync-now"
                ? "REGISTRATION_SHEET_SYNC_REQUESTED"
                : "REGISTRATION_SHEET_SYNC_RETRIED",
            metadata: { eventId },
          },
        });
        return {
          queued: 1,
          nextCursor: null,
          ...(data.action === "sync-now"
            ? { syncId: data.id, revision: queued.revision }
            : {}),
        };
      }
      if (
        !(await tx.eventEdition.findUnique({
          where: { id: data.eventId },
          select: { id: true },
        }))
      )
        throw new AppError("INVALID_REQUEST", 404, "Choose an existing event.");
      const rows = await tx.registration.findMany({
        where: {
          eventId: data.eventId,
          ...(data.cursor ? { id: { gt: data.cursor } } : {}),
        },
        orderBy: { id: "asc" },
        take: 101,
        select: { id: true },
      });
      const batch = rows.slice(0, 100);
      for (const row of batch) await queueSheetSync(tx, row.id, data.eventId);
      await tx.auditEvent.create({
        data: {
          actorId: actor.userId,
          targetId: data.eventId,
          action: "REGISTRATIONS_SHEETS_BACKFILL_REQUESTED",
          metadata: { eventId: data.eventId, count: batch.length },
        },
      });
      return {
        queued: batch.length,
        nextCursor: rows.length > 100 ? batch.at(-1)!.id : null,
      };
    },
    { timeout: 30000, maxWait: 10000 },
  );
}
