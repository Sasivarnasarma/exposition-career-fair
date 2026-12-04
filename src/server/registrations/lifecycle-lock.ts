import "server-only";
import type { Prisma } from "../../generated/prisma/client";

export async function lockRegistrationEmail(
  tx: Prisma.TransactionClient,
  eventId: string,
  email: string,
) {
  await tx.$executeRaw`SET LOCAL lock_timeout = '10s'`;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${JSON.stringify([eventId, email])}, 0))`;
}
