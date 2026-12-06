import "server-only";
import { after } from "next/server";
import { runSheetsWorker } from "./worker";
import { getDatabase } from "../db";
export function dispatchSheetsAfterResponse(target?: {
  reference?: string;
  ids?: string[];
}) {
  try {
    after(async () => {
      try {
        const record = target?.reference
          ? await getDatabase().registration.findUnique({
              where: { reference: target.reference },
              select: { id: true },
            })
          : null;
        await runSheetsWorker({
          maxJobs: 2,
          jobIds: target?.ids || (record ? [record.id] : undefined),
        });
      } catch {
        /* Queued work remains available for the recovery worker. */
      }
    });
  } catch {
    // A scheduling failure must not turn a committed registration change into
    // an HTTP error. The durable job is still recovered by the cron/CLI worker.
  }
}
