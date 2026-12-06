import "server-only";
import { getDatabase } from "../db";
import { runSheetsWorker } from "./worker";
import type { SheetTransport } from "./transport";

export async function deliverSheetNow(
  id: string,
  revision: number,
  transport?: SheetTransport,
) {
  // Keep the job as a recovery record, but wait for the targeted delivery now.
  try {
    await runSheetsWorker({ maxJobs: 1, jobIds: [id], transport });
  } catch {
    /* A database/transport failure leaves the durable job recoverable. */
  }
  const job = await getDatabase().sheetSyncJob.findUnique({
    where: { registrationId: id },
  });
  const synced = !!job && job.state === "SYNCED" && job.revision >= revision;
  return {
    delivery: synced
      ? "synced"
      : job?.state === "PROCESSING"
        ? "processing"
        : "pending",
  };
}
