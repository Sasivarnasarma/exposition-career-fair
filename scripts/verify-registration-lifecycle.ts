import "./load-env";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { getDatabase } from "../src/server/db";
import { handleAuth } from "../src/server/auth/handler";
import { persistRegistration } from "../src/server/registrations/persist";
import {
  changeRegistrationState,
  getRestoreComparison,
} from "../src/server/admin/registration-lifecycle";
import {
  getCandidateList,
  getDashboardStats,
} from "../src/server/admin/candidates";
import { createCandidateExport } from "../src/server/admin/csv";
import {
  consumeCandidateToken,
  queueCandidateResend,
} from "../src/server/email/verification";
import { hashEmailToken, randomEmailToken } from "../src/server/email/tokens";
import { runEmailWorker } from "../src/server/email/worker";
import {
  POST,
  GET,
} from "../src/app/api/admin/registrations/[id]/lifecycle/route";
import { rateLimitKey } from "../src/server/security/rate-limit";

let step = "setup";
async function verify() {
  if (
    (process.env.DATABASE_TEST_MODE !== "dedicated-development" &&
      !process.argv.includes("--scoped-shared-database")) ||
    process.env.NODE_ENV === "production"
  )
    throw new Error("Dedicated development opt-in required");
  const db = getDatabase(),
    savedEnv = { ...process.env },
    savedFetch = globalThis.fetch;
  const scope = `registration-bin-test-${randomUUID()}`,
    eventId = scope;
  const users: string[] = [],
    keys: string[] = [];
  const password = randomBytes(24).toString("hex"),
    origin = new URL(process.env.BETTER_AUTH_URL!).origin;
  let eventCreated = false;
  process.env.RATE_LIMIT_SECRET = randomBytes(32).toString("hex");
  process.env.REGISTRATION_EVENT_ID = eventId;
  const input = (name = "Example Candidate", updates = false) => ({
    personal: {
      fullName: name,
      email: `${scope}@example.org`,
      phone: "+94 77 123 4567",
      districtId: "district-colombo",
    },
    academic: {
      institutionName: "Example institution",
      facultyName: "Example faculty",
      degreeName: "Example degree",
      academicYearId: "year-graduate",
      graduationYear: 2026,
    },
    preferences: {
      positionIds: ["software-engineer"],
      firstPreferencePositionId: "software-engineer",
      opportunityIds: ["internship"],
    },
    additional: {
      referralSourceId: "referral-social",
      accurate: true,
      updates,
      privacyAgreed: true,
      privacyVersion: "bin-test",
    },
  });
  const context = (id: string) => ({ params: Promise.resolve({ id }) });
  try {
    globalThis.fetch = async (target) => {
      if (
        String(target) ===
        "https://challenges.cloudflare.com/turnstile/v0/siteverify"
      )
        return Response.json({ success: true, hostname: "example.com" });
      throw new Error(
        "External delivery disabled during lifecycle verification",
      );
    };
    step = "create-test-admins";
    for (const role of ["ADMIN", "SUPER_ADMIN"] as const) {
      const id = randomUUID();
      users.push(id);
      await db.user.create({
        data: {
          id,
          name: "Example Organiser",
          email: `${scope}-${users.length}@example.org`,
          emailVerified: true,
          accounts: {
            create: {
              id: randomUUID(),
              accountId: id,
              providerId: "credential",
              password: await hashPassword(password),
            },
          },
          admin: { create: { role, active: true } },
        },
      });
      keys.push(
        rateLimitKey("registration-management", id),
        rateLimitKey("admin-export", id),
      );
    }
    const login = async (index: number) => {
      const email = `${scope}-${index + 1}@example.org`;
      keys.push(
        rateLimitKey("admin-login", "global"),
        rateLimitKey("admin-login", `account:${email}`),
      );
      const response = await handleAuth(
        new Request(`${origin}/api/auth/sign-in/email`, {
          method: "POST",
          headers: {
            origin,
            "Content-Type": "application/json",
            "x-captcha-response": "XXXX.DUMMY.TOKEN.XXXX",
          },
          body: JSON.stringify({ email, password }),
        }),
      );
      assert.equal(response.status, 200);
      return new Headers({
        cookie: response.headers
          .getSetCookie()
          .map((cookie) => cookie.split(";", 1)[0])
          .join("; "),
      });
    };
    step = "test-admin-sign-in";
    const admin = await login(0),
      superAdmin = await login(1);
    step = "create-test-event";
    await db.eventEdition.create({
      data: {
        id: eventId,
        name: "Disposable registration lifecycle verification",
        year: 2027,
        registrationOpen: true,
        privacyVersion: "bin-test",
      },
    });
    eventCreated = true;
    step = "create-test-registration";
    const oldKey = randomUUID();
    const receipt = await persistRegistration(eventId, input(), oldKey);
    const old = await db.registration.findUniqueOrThrow({
      where: { reference: receipt.reference },
    });
    const token = randomEmailToken();
    await db.candidateVerification.create({
      data: {
        registrationId: old.id,
        tokenHash: hashEmailToken(token),
        expiresAt: new Date(Date.now() + 3600000),
      },
    });
    const verifiedAt = new Date("2026-12-01T00:00:00Z");
    await db.registration.update({
      where: { id: old.id },
      data: { emailVerifiedAt: verifiedAt },
    });
    const payload = (
      action: string,
      reference = old.reference,
      expectedActiveId?: string,
    ) => ({
      action,
      reference,
      ...(expectedActiveId ? { expectedActiveId } : {}),
    });
    const request = (
      headers: Headers,
      body: unknown,
      requestOrigin = origin,
    ) => {
      const values = new Headers(headers);
      values.set("origin", requestOrigin);
      values.set("Content-Type", "application/json");
      return new Request(
        `${origin}/api/admin/registrations/${old.id}/lifecycle`,
        { method: "POST", headers: values, body: JSON.stringify(body) },
      );
    };
    step = "security-and-trash";
    assert.equal(
      (
        await POST(
          request(admin, payload("trash"), "https://untrusted.example.org"),
          context(old.id),
        )
      ).status,
      403,
    );
    assert.equal(
      (await POST(request(new Headers(), payload("trash")), context(old.id)))
        .status,
      403,
    );
    assert.equal(
      (
        await GET(
          new Request(`${origin}/api/admin/registrations/${old.id}/lifecycle`),
          context(old.id),
        )
      ).status,
      403,
    );
    assert.equal(
      (await POST(request(admin, payload("trash")), context(old.id))).status,
      200,
    );
    assert.ok(
      (await db.registration.findUniqueOrThrow({ where: { id: old.id } }))
        .deletedAt,
    );
    assert.equal(
      (await getCandidateList(admin, { eventId, page: 1 })).total,
      0,
    );
    assert.equal(
      (await getCandidateList(admin, { eventId, page: 1, status: "bin" }))
        .total,
      1,
    );
    assert.equal((await getDashboardStats(admin, eventId)).total, 0);
    const exportResponse = await createCandidateExport(
      new Request(
        `${origin}/api/admin/registrations/export?eventId=${eventId}&scope=all`,
        { headers: admin },
      ),
    );
    assert.ok(!(await exportResponse.text()).includes(old.email));
    const jobs = await db.emailJob.findMany({
      where: { registrationId: old.id },
    });
    assert.ok(
      jobs.every(
        (job) => job.state === "CANCELLED" && job.payloadCiphertext === null,
      ),
    );
    await assert.rejects(consumeCandidateToken(token));
    await assert.rejects(persistRegistration(eventId, input(), oldKey));
    let sent = 0;
    await runEmailWorker({
      jobIds: jobs.map((job) => job.id),
      transport: async () => {
        sent++;
        return { id: "simulated" };
      },
    });
    assert.equal(sent, 0);
    step = "reregister-and-compare";
    const freshReceipt = await persistRegistration(
      eventId,
      input("New Example Candidate", true),
      randomUUID(),
    );
    const fresh = await db.registration.findUniqueOrThrow({
      where: { reference: freshReceipt.reference },
    });
    step = "new-registration-verification-queue";
    await queueCandidateResend(fresh.email);
    await assert.rejects(persistRegistration(eventId, input(), randomUUID()));
    step = "restore-comparison";
    const comparison = await getRestoreComparison(admin, old.id);
    assert.equal(comparison.conflict?.activeId, fresh.id);
    assert.ok(
      comparison.conflict?.rows.find((row) => row.label === "Full name")
        ?.different,
    );
    assert.ok(
      comparison.conflict?.rows.find((row) => row.label === "Event updates")
        ?.different,
    );
    await assert.rejects(
      changeRegistrationState(admin, old.id, payload("restore")),
    );
    await assert.rejects(
      changeRegistrationState(
        admin,
        old.id,
        payload("replace", old.reference, randomUUID()),
      ),
    );
    step = "keep-current-registration";
    await changeRegistrationState(
      admin,
      old.id,
      payload("keep-current", old.reference, fresh.id),
    );
    assert.equal(
      (await db.registration.findUniqueOrThrow({ where: { id: fresh.id } }))
        .deletedAt,
      null,
    );
    step = "replace-active-registration";
    await changeRegistrationState(
      admin,
      old.id,
      payload("replace", old.reference, fresh.id),
    );
    const restored = await db.registration.findUniqueOrThrow({
      where: { id: old.id },
      include: { consent: true },
    });
    assert.equal(restored.deletedAt, null);
    assert.equal(
      restored.emailVerifiedAt?.toISOString(),
      verifiedAt.toISOString(),
    );
    assert.equal(restored.consent?.updates, false);
    const displaced = await db.registration.findUniqueOrThrow({
      where: { id: fresh.id },
      include: { consent: true },
    });
    assert.ok(displaced.deletedAt);
    assert.equal(displaced.emailVerifiedAt, null);
    assert.equal(displaced.consent?.updates, true);
    await assert.rejects(consumeCandidateToken(token));
    const before = await db.emailJob.count({
      where: { registrationId: fresh.id },
    });
    await queueCandidateResend(fresh.email);
    assert.equal(
      await db.emailJob.count({ where: { registrationId: fresh.id } }),
      before,
    );
    step = "restored-verification-resend";
    await changeRegistrationState(admin, old.id, payload("trash"));
    await changeRegistrationState(
      admin,
      fresh.id,
      payload("restore", fresh.reference),
    );
    const beforeRestoredResend = await db.emailJob.count({
      where: { registrationId: fresh.id, kind: "CANDIDATE_VERIFICATION" },
    });
    await queueCandidateResend(fresh.email);
    assert.equal(
      await db.emailJob.count({
        where: { registrationId: fresh.id, kind: "CANDIDATE_VERIFICATION" },
      }),
      beforeRestoredResend + 1,
    );
    await changeRegistrationState(
      admin,
      fresh.id,
      payload("trash", fresh.reference),
    );
    await changeRegistrationState(admin, old.id, payload("restore"));
    step = "concurrent-restoration";
    await changeRegistrationState(admin, old.id, payload("trash"));
    const race = await Promise.allSettled([
      changeRegistrationState(admin, old.id, payload("restore")),
      changeRegistrationState(
        admin,
        fresh.id,
        payload("restore", fresh.reference),
      ),
    ]);
    assert.equal(
      race.filter((result) => result.status === "fulfilled").length,
      1,
    );
    const active = await db.registration.findFirstOrThrow({
      where: { eventId, deletedAt: null },
    });
    await changeRegistrationState(
      admin,
      active.id,
      payload("trash", active.reference),
    );
    step = "signup-restore-race";
    const signupRace = await Promise.allSettled([
      persistRegistration(
        eventId,
        input("Third Example Candidate"),
        randomUUID(),
      ),
      changeRegistrationState(admin, old.id, payload("restore")),
    ]);
    assert.equal(
      signupRace.filter((result) => result.status === "fulfilled").length,
      1,
    );
    assert.equal(
      await db.registration.count({ where: { eventId, deletedAt: null } }),
      1,
    );
    step = "permanent-deletion-and-audit";
    const bin = await db.registration.findFirstOrThrow({
      where: { eventId, deletedAt: { not: null } },
    });
    await assert.rejects(
      changeRegistrationState(admin, bin.id, payload("purge", bin.reference)),
    );
    await assert.rejects(
      changeRegistrationState(
        superAdmin,
        bin.id,
        payload("purge", "wrong-reference"),
      ),
    );
    await changeRegistrationState(
      superAdmin,
      bin.id,
      payload("purge", bin.reference),
    );
    assert.equal(
      await db.registration.findUnique({ where: { id: bin.id } }),
      null,
    );
    assert.equal(
      await db.consentRecord.count({ where: { registrationId: bin.id } }),
      0,
    );
    const audits = await db.auditEvent.findMany({
      where: { actorId: { in: users } },
    });
    for (const action of [
      "REGISTRATION_DELETED",
      "REGISTRATION_RESTORE_CONFLICT_KEPT_ACTIVE",
      "REGISTRATION_RESTORED_REPLACING_ACTIVE",
      "REGISTRATION_RESTORED",
      "REGISTRATION_PERMANENTLY_DELETED",
    ])
      assert.ok(
        audits.some((audit) => audit.action === action),
        action,
      );
    console.log(
      "Registration lifecycle verified: permissions, bin visibility, re-registration, conflict comparison, atomic replacement, concurrent signup/restore, revoked links, cancelled jobs, permanent deletion and audit records.",
    );
  } finally {
    globalThis.fetch = savedFetch;
    try {
      if (eventCreated)
        await db.$transaction(
          async (tx) => {
            await tx.sheetSyncJob.deleteMany({ where: { eventId } });
            await tx.registration.deleteMany({ where: { eventId } });
            await tx.eventEdition.delete({ where: { id: eventId } });
          },
          { timeout: 30000, maxWait: 10000 },
        );
      await db.auditEvent.deleteMany({ where: { actorId: { in: users } } });
      await db.user.deleteMany({ where: { id: { in: users } } });
      await db.rateLimitBucket.deleteMany({ where: { key: { in: keys } } });
    } finally {
      for (const key of Object.keys(process.env))
        if (!(key in savedEnv)) delete process.env[key];
      Object.assign(process.env, savedEnv);
      await db.$disconnect();
    }
  }
}
verify().catch((error: unknown) => {
  console.error(
    JSON.stringify({
      verified: false,
      step,
      ...(typeof error === "object" &&
      error &&
      "code" in error &&
      typeof error.code === "string" &&
      /^[A-Z0-9_]{1,50}$/.test(error.code)
        ? { code: error.code }
        : {}),
      ...(error instanceof assert.AssertionError &&
      typeof error.actual === "number"
        ? { actual: error.actual, expected: error.expected }
        : {}),
      ...(error instanceof Error
        ? {
            transactionHint: error.message
              .match(
                /timeout (?:for this transaction was|of) \d+ ?ms|\d+ ?ms (?:have|has) passed|Unable to start a transaction|Transaction already closed/gi,
              )
              ?.join("; "),
          }
        : {}),
    }),
  );
  process.exitCode = 1;
});
