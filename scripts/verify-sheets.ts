import "./load-env";
import assert from "node:assert/strict";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { getDatabase } from "../src/server/db";
import { queueSheetSync } from "../src/server/sheets/queue";
import { runSheetsWorker } from "../src/server/sheets/worker";
import {
  getSheetSyncStatus,
  changeSheetSync,
} from "../src/server/sheets/admin";
import { changeRegistrationState } from "../src/server/admin/registration-lifecycle";
import { consumeCandidateToken } from "../src/server/email/verification";
import { hashEmailToken } from "../src/server/email/tokens";
import { sheetColumns } from "../src/shared/sheets";
import { requireAdmin } from "../src/server/auth/permissions";
import { POST as sheetRoute } from "../src/app/api/admin/sheets/route";
import { rateLimitKey } from "../src/server/security/rate-limit";
import type { SheetMessage } from "../src/server/sheets/transport";
import { deliverSheetNow } from "../src/server/sheets/immediate";

let step = "setup";
async function verify() {
  if (
    (process.env.DATABASE_TEST_MODE !== "dedicated-development" &&
      !process.argv.includes("--scoped-shared-database")) ||
    process.env.NODE_ENV === "production"
  )
    throw new Error("Explicit scoped development test opt-in required");
  const db = getDatabase(),
    saved = { ...process.env },
    originalFetch = globalThis.fetch;
  const eventId = `sheets-test-${randomUUID()}`,
    users: string[] = [],
    id = randomUUID();
  let eventCreated = false;
  const sent: SheetMessage[] = [];
  const transport = async (message: SheetMessage) => {
    sent.push(message);
  };
  try {
    // No network transport, mail or CAPTCHA is involved in this verification.
    globalThis.fetch = async () => {
      throw new Error("External delivery disabled during sheet verification");
    };
    delete process.env.VERCEL_ENV;
    process.env.GOOGLE_SHEETS_SYNC_ENABLED = "true";
    process.env.GOOGLE_SHEETS_WEBHOOK_URL =
      "https://script.google.com/macros/s/example-test/exec";
    process.env.GOOGLE_SHEETS_SYNC_SECRET = randomBytes(32).toString("hex");
    const headers: Headers[] = [];
    for (const role of ["SUPER_ADMIN", "ADMIN"] as const) {
      const userId = randomUUID(),
        token = randomBytes(32).toString("hex");
      users.push(userId);
      await db.user.create({
        data: {
          id: userId,
          name: "Example sheet verifier",
          email: `${eventId}-${users.length}@example.org`,
          emailVerified: true,
          admin: { create: { role, active: true } },
          sessions: {
            create: {
              id: randomUUID(),
              token,
              expiresAt: new Date(Date.now() + 600000),
            },
          },
        },
      });
      const signature = createHmac("sha256", process.env.BETTER_AUTH_SECRET!)
        .update(token)
        .digest("base64");
      headers.push(
        new Headers({
          cookie: `exposition-admin.session_token=${encodeURIComponent(token + "." + signature)}`,
        }),
      );
    }
    assert.equal((await requireAdmin(headers[1], "sheets:read")).role, "ADMIN");
    await db.eventEdition.create({
      data: {
        id: eventId,
        name: "Disposable Google Sheets verification",
        year: 2027,
        privacyVersion: "sheets-test",
      },
    });
    eventCreated = true;
    const reference = `EXPO-2027-${randomUUID().replaceAll("-", "").toUpperCase()}`;
    await db.$transaction(
      async (tx) => {
        await tx.registration.create({
          data: {
            id,
            eventId,
            reference,
            fullName: "Example Candidate",
            email: `${eventId}@example.org`,
            phone: "+94771234567",
            districtId: "district-colombo",
            institutionName: "Example institution",
            facultyName: "Example faculty",
            degreeName: "Example degree",
            academicYearId: "year-graduate",
            graduationYear: 2026,
            firstPreferencePositionId: "software-engineer",
            referralSourceId: "referral-social",
            idempotencyKey: randomUUID(),
            requestHash: "sheet-test",
          },
        });
        await tx.registrationPosition.create({
          data: { registrationId: id, positionId: "software-engineer" },
        });
        await tx.consentRecord.create({
          data: {
            registrationId: id,
            accurate: true,
            privacyAgreed: true,
            updates: false,
            privacyVersion: "sheets-test",
          },
        });
        await queueSheetSync(tx, id, eventId);
      },
      { timeout: 20000, maxWait: 10000 },
    );
    step = "atomic-queue-and-disabled-worker";
    await assert.rejects(
      db.$transaction(async (tx) => {
        await queueSheetSync(tx, id, eventId);
        throw new Error("Rollback");
      }),
    );
    assert.equal(
      (
        await db.sheetSyncJob.findUniqueOrThrow({
          where: { registrationId: id },
        })
      ).revision,
      1,
    );
    await db.$transaction((tx) => queueSheetSync(tx, id, eventId));
    assert.equal(await db.sheetSyncJob.count({ where: { eventId } }), 1);
    assert.equal(
      (
        await db.sheetSyncJob.findUniqueOrThrow({
          where: { registrationId: id },
        })
      ).revision,
      2,
    );
    process.env.GOOGLE_SHEETS_SYNC_ENABLED = "false";
    assert.equal(
      (await runSheetsWorker({ jobIds: [id], transport })).disabled,
      true,
    );
    assert.equal(sent.length, 0);
    process.env.GOOGLE_SHEETS_SYNC_ENABLED = "true";
    step = "retry-and-role-boundaries";
    const api = (
      body: unknown,
      requestHeaders: Headers,
      origin = process.env.BETTER_AUTH_URL!,
    ) => {
      const apiHeaders = new Headers(requestHeaders);
      apiHeaders.set("origin", new URL(origin).origin);
      apiHeaders.set("content-type", "application/json");
      return sheetRoute(
        new Request(new URL("/api/admin/sheets", process.env.BETTER_AUTH_URL), {
          method: "POST",
          headers: apiHeaders,
          body: JSON.stringify(body),
        }),
      );
    };
    assert.equal(
      (await api({ action: "retry", id }, new Headers())).status,
      403,
    );
    assert.equal(
      (await api({ action: "retry", id }, headers[1], "https://example.org"))
        .status,
      403,
    );
    assert.equal(
      (await api({ action: "backfill", eventId }, headers[1])).status,
      403,
    );
    assert.equal(
      (await api({ action: "retry", id, unexpected: true }, headers[1])).status,
      400,
    );
    await assert.rejects(getSheetSyncStatus(new Headers(), { eventId }));
    await assert.rejects(
      changeSheetSync(headers[1], { action: "backfill", eventId }),
    );
    await runSheetsWorker({
      jobIds: [id],
      maxJobs: 1,
      transport: async () => {
        throw new Error("private failure");
      },
    });
    let job = await db.sheetSyncJob.findUniqueOrThrow({
      where: { registrationId: id },
    });
    assert.equal(job.state, "PENDING");
    assert.equal(job.lastErrorCode, "SYNC_UNAVAILABLE");
    assert.ok(job.availableAt > new Date());
    await db.sheetSyncJob.update({
      where: { registrationId: id },
      data: { availableAt: new Date(0), attempts: 7 },
    });
    await runSheetsWorker({
      jobIds: [id],
      maxJobs: 1,
      transport: async () => {
        throw new Error("private failure");
      },
    });
    assert.equal(
      (
        await db.sheetSyncJob.findUniqueOrThrow({
          where: { registrationId: id },
        })
      ).state,
      "FAILED",
    );
    assert.equal((await api({ action: "retry", id }, headers[1])).status, 200);
    step = "concurrent-claims-and-newer-work";
    await Promise.all([
      runSheetsWorker({ jobIds: [id], maxJobs: 1, transport }),
      runSheetsWorker({ jobIds: [id], maxJobs: 1, transport }),
    ]);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].cells.length, sheetColumns.length);
    assert.equal(sent[0].cells[4], "Example Candidate");
    assert.equal(
      (
        await db.sheetSyncJob.findUniqueOrThrow({
          where: { registrationId: id },
        })
      ).state,
      "SYNCED",
    );
    await db.$transaction((tx) => queueSheetSync(tx, id, eventId));
    await runSheetsWorker({
      jobIds: [id],
      maxJobs: 1,
      transport: async () => {
        await db.$transaction((tx) => queueSheetSync(tx, id, eventId));
      },
    });
    assert.equal(
      (
        await db.sheetSyncJob.findUniqueOrThrow({
          where: { registrationId: id },
        })
      ).state,
      "PENDING",
    );
    step = "immediate-delivery";
    const immediate = await changeSheetSync(headers[1], {
      action: "sync-now",
      id,
    });
    assert.ok("syncId" in immediate && immediate.syncId && immediate.revision);
    assert.equal(
      (await deliverSheetNow(immediate.syncId, immediate.revision, transport))
        .delivery,
      "synced",
    );
    const attempt = await api({ action: "sync-now", id }, headers[1]);
    assert.equal(attempt.status, 200);
    assert.equal((await attempt.json()).delivery, "pending");
    await db.sheetSyncJob.update({
      where: { registrationId: id },
      data: {
        state: "PROCESSING",
        lockedAt: new Date(),
        leaseToken: "current-claim",
      },
    });
    await assert.rejects(
      changeSheetSync(headers[1], { action: "sync-now", id }),
    );
    await db.sheetSyncJob.update({
      where: { registrationId: id },
      data: {
        state: "PROCESSING",
        lockedAt: new Date(0),
        leaseToken: "expired",
      },
    });
    await runSheetsWorker({ jobIds: [id], maxJobs: 1, transport });
    assert.equal(
      (
        await db.sheetSyncJob.findUniqueOrThrow({
          where: { registrationId: id },
        })
      ).state,
      "SYNCED",
    );
    step = "verification-and-registration-lifecycle";
    const token = randomBytes(32).toString("base64url");
    await db.candidateVerification.create({
      data: {
        registrationId: id,
        tokenHash: hashEmailToken(token),
        expiresAt: new Date(Date.now() + 600000),
      },
    });
    assert.equal((await consumeCandidateToken(token)).status, "verified");
    await runSheetsWorker({ jobIds: [id], maxJobs: 1, transport });
    assert.ok(sent.at(-1)!.cells[28]);
    await changeRegistrationState(headers[1], id, {
      action: "trash",
      reference,
    });
    await runSheetsWorker({ jobIds: [id], maxJobs: 1, transport });
    assert.equal(sent.at(-1)!.operation, "delete");
    assert.deepEqual(sent.at(-1)!.cells, []);
    await changeRegistrationState(headers[1], id, {
      action: "restore",
      reference,
    });
    await runSheetsWorker({ jobIds: [id], maxJobs: 1, transport });
    assert.equal(sent.at(-1)!.operation, "upsert");
    const backfill = await changeSheetSync(headers[0], {
      action: "backfill",
      eventId,
    });
    assert.equal(backfill.queued, 1);
    const status = await getSheetSyncStatus(headers[1], { eventId });
    assert.equal(status.total, 1);
    assert.equal(status.superAdmin, false);
    await changeRegistrationState(headers[1], id, {
      action: "trash",
      reference,
    });
    await changeRegistrationState(headers[0], id, {
      action: "purge",
      reference,
    });
    assert.equal(await db.registration.findUnique({ where: { id } }), null);
    job = await db.sheetSyncJob.findUniqueOrThrow({
      where: { registrationId: id },
    });
    assert.equal(job.state, "PENDING");
    await runSheetsWorker({ jobIds: [id], maxJobs: 1, transport });
    assert.equal(sent.at(-1)!.operation, "delete");
    assert.equal(
      (await getSheetSyncStatus(headers[0], { eventId })).rows[0].exists,
      false,
    );
    assert.ok(
      await db.auditEvent.count({
        where: {
          actorId: { in: users },
          action: "REGISTRATIONS_SHEETS_BACKFILL_REQUESTED",
        },
      }),
    );
    console.log(
      "Google Sheets verified: transactional queue, disabled delivery, claims and stale leases, bounded retries, roles, backfill, verification, bin, restore, purge survival and audit records. Transport simulated; no Google or email delivery.",
    );
  } finally {
    globalThis.fetch = originalFetch;
    try {
      await db.$transaction(
        async (tx) => {
          await tx.sheetSyncJob.deleteMany({ where: { eventId } });
          await tx.auditEvent.deleteMany({ where: { actorId: { in: users } } });
          if (eventCreated) {
            await tx.registration.deleteMany({ where: { eventId } });
            await tx.eventEdition.delete({ where: { id: eventId } });
          }
          await tx.user.deleteMany({ where: { id: { in: users } } });
          await tx.rateLimitBucket.deleteMany({
            where: {
              key: {
                in: users.map((userId) =>
                  rateLimitKey("sheets-management", userId),
                ),
              },
            },
          });
        },
        { timeout: 30000, maxWait: 10000 },
      );
      assert.equal(await db.sheetSyncJob.count({ where: { eventId } }), 0);
      console.log("Scoped Google Sheets fixtures removed.");
    } finally {
      for (const key of Object.keys(process.env))
        if (!(key in saved)) delete process.env[key];
      Object.assign(process.env, saved);
      await db.$disconnect();
    }
  }
}
verify().catch((error: unknown) => {
  console.error(
    JSON.stringify({
      verified: false,
      step,
      ...(error instanceof assert.AssertionError
        ? { assertion: error.operator }
        : {}),
      ...(typeof error === "object" &&
      error &&
      "code" in error &&
      typeof error.code === "string" &&
      /^[A-Z0-9_]{1,40}$/.test(error.code)
        ? { code: error.code }
        : {}),
    }),
  );
  process.exitCode = 1;
});
