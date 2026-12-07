import "server-only";
import { runSheetsWorker } from "./worker";

type BatchResult = Awaited<ReturnType<typeof runSheetsWorker>>;

// Leave one minute of the cron's five-minute limit for an in-flight job and response.
const CLAIM_WINDOW_MS = 240_000;

export async function drainSheetsQueue(
  runOne: () => Promise<BatchResult> = () => runSheetsWorker({ maxJobs: 1 }),
  now: () => number = () => performance.now(),
) {
  const deadline = now() + CLAIM_WINDOW_MS;
  const totals = { disabled: false, processed: 0, synced: 0, failed: 0 };
  while (now() < deadline) {
    const batch = await runOne();
    totals.processed += batch.processed;
    totals.synced += batch.synced;
    totals.failed += batch.failed;
    if (batch.disabled)
      return { ...totals, disabled: true, stopReason: "disabled" as const };
    if (batch.processed === 0)
      return { ...totals, stopReason: "no-eligible-jobs" as const };
  }
  // Unclaimed work stays durable for the next cron or an administrator's Sync now.
  return { ...totals, stopReason: "time-limit" as const };
}
