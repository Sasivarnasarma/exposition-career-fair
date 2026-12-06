import "server-only";
import type { Prisma } from "../../generated/prisma/client";
export async function queueSheetSync(
  tx: Prisma.TransactionClient,
  registrationId: string,
  eventId: string,
) {
  return tx.sheetSyncJob.upsert({
    where: { registrationId },
    create: { registrationId, eventId },
    update: {
      revision: { increment: 1 },
      state: "PENDING",
      attempts: 0,
      availableAt: new Date(),
      lockedAt: null,
      leaseToken: null,
      lastErrorCode: null,
    },
  });
}
