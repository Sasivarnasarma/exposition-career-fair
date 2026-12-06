import "./load-env";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { getDatabase } from "../src/server/db";
import { handleAuth } from "../src/server/auth/handler";
import {
  getAuditLogList,
  getAuditLogDetail,
  getAuditFilterOptions,
} from "../src/server/admin/audit-log";
import { GET } from "../src/app/api/admin/activity/[id]/route";
import { rateLimitKey } from "../src/server/security/rate-limit";
import type { Prisma } from "../src/generated/prisma/client";

let step = "setup";
async function verify() {
  if (
    (process.env.DATABASE_TEST_MODE !== "dedicated-development" &&
      !process.argv.includes("--scoped-shared-database")) ||
    process.env.NODE_ENV === "production"
  )
    throw new Error("Development opt-in required");
  const db = getDatabase(),
    savedEnv = { ...process.env },
    savedFetch = globalThis.fetch;
  const scope = `audit-view-test-${randomUUID()}`,
    eventId = scope,
    users: string[] = [],
    auditIds: string[] = [],
    invitationIds: string[] = [],
    keys: string[] = [];
  const password = randomBytes(24).toString("hex"),
    origin = new URL(process.env.BETTER_AUTH_URL!).origin;
  let eventCreated = false;
  process.env.RATE_LIMIT_SECRET = randomBytes(32).toString("hex");
  const api = (id: string, headers = new Headers()) =>
    GET(new Request(`${origin}/api/admin/activity/${id}`, { headers }), {
      params: Promise.resolve({ id }),
    });
  try {
    globalThis.fetch = async (target) => {
      if (
        String(target) ===
        "https://challenges.cloudflare.com/turnstile/v0/siteverify"
      )
        return Response.json({ success: true, hostname: "example.com" });
      throw new Error("External calls disabled during audit verification");
    };
    step = "test-accounts";
    for (const role of ["SUPER_ADMIN", "ADMIN"] as const) {
      const id = randomUUID();
      users.push(id);
      await db.user.create({
        data: {
          id,
          name:
            role === "SUPER_ADMIN"
              ? "Example Super Administrator"
              : "Example Administrator",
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
          .map((value) => value.split(";", 1)[0])
          .join("; "),
      });
    };
    const superHeaders = await login(0),
      adminHeaders = await login(1);
    await db.eventEdition.create({
      data: {
        id: eventId,
        name: "Disposable activity log verification",
        year: 2027,
        privacyVersion: "audit-test",
      },
    });
    eventCreated = true;
    const registrationId = randomUUID(),
      reference = `EXPO-2027-${randomUUID().replaceAll("-", "").toUpperCase()}`;
    await db.$transaction(
      async (tx) => {
        await tx.registration.create({
          data: {
            id: registrationId,
            eventId,
            reference,
            fullName: "Example Candidate",
            email: `${scope}-candidate@example.org`,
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
            requestHash: "audit-fixture",
          },
        });
        await tx.registrationPosition.create({
          data: { registrationId, positionId: "software-engineer" },
        });
      },
      { timeout: 20000, maxWait: 10000 },
    );
    const secret = "example-private-token-not-for-display";
    const paginated = Array.from({ length: 32 }, () => ({
      id: randomUUID(),
      actorId: users[0],
      action: "REGISTRATION_RESTORED",
      targetId: registrationId,
      createdAt: new Date("2027-01-01T18:29:59Z"),
      metadata: {
        eventId,
        token: secret,
        password: secret,
        arbitrary: { secret },
      },
    }));
    auditIds.push(...paginated.map((row) => row.id));
    await db.auditEvent.createMany({ data: paginated });
    const fixture = async (
      action: string,
      targetId: string | null,
      metadata: Prisma.InputJsonObject,
      actorId: string | null = users[0],
    ) => {
      const id = randomUUID();
      auditIds.push(id);
      await db.auditEvent.create({
        data: {
          id,
          actorId,
          action,
          targetId,
          createdAt: new Date("2027-01-01T18:30:00Z"),
          metadata,
        },
      });
      return id;
    };
    const removed = await fixture(
      "REGISTRATION_PERMANENTLY_DELETED",
      randomUUID(),
      { eventId, secret },
      null,
    );
    const exported = await fixture("REGISTRATIONS_EXPORTED", eventId, {
      scope: "filtered",
      count: 7,
      filterFields: ["q", "verified", "token"],
      secret,
    });
    const unknown = await fixture("UNRECOGNISED_PRIVATE_ACTION", randomUUID(), {
      eventId,
      password: secret,
    });
    const invitationId = randomUUID();
    invitationIds.push(invitationId);
    await db.adminInvitation.create({
      data: {
        id: invitationId,
        email: `${scope}-invited@example.org`,
        tokenHash: randomBytes(32).toString("hex"),
        invitedById: users[0],
        expiresAt: new Date(Date.now() + 3600000),
      },
    });
    const invited = await fixture("ADMIN_INVITATION_CREATED", invitationId, {
      secret,
    });
    const accepted = await fixture("ADMIN_INVITATION_ACCEPTED", users[1], {
      secret,
    });
    step = "authorization";
    for (const headers of [new Headers(), adminHeaders]) {
      assert.equal((await api(paginated[0].id, headers)).status, 403);
      await assert.rejects(getAuditLogList(headers, { page: 1, eventId }));
      await assert.rejects(getAuditFilterOptions(headers));
    }
    step = "filter-pagination-and-day-boundary";
    const filters = {
      page: 1,
      eventId,
      actorId: users[0],
      action: "REGISTRATION_RESTORED" as const,
      from: "2027-01-01",
      to: "2027-01-01",
    };
    const first = await getAuditLogList(superHeaders, filters),
      second = await getAuditLogList(superHeaders, { ...filters, page: 2 });
    assert.equal(first.total, 32);
    assert.equal(first.rows.length, 25);
    assert.equal(second.rows.length, 7);
    assert.equal(
      new Set([...first.rows, ...second.rows].map((row) => row.id)).size,
      32,
    );
    assert.deepEqual(
      (await getAuditLogList(superHeaders, filters)).rows.map((row) => row.id),
      first.rows.map((row) => row.id),
    );
    assert.equal(
      (await getAuditLogList(superHeaders, { ...filters, page: 100000 })).page,
      2,
    );
    assert.equal(
      (
        await getAuditLogList(superHeaders, {
          ...filters,
          from: "2027-01-02",
          to: "2027-01-02",
        })
      ).total,
      0,
    );
    assert.equal(
      (
        await getAuditLogList(superHeaders, {
          page: 1,
          eventId,
          actorId: "former",
        })
      ).total,
      1,
    );
    assert.equal(
      (
        await getAuditLogList(superHeaders, {
          page: 1,
          eventId,
          action: "other",
        })
      ).total,
      1,
    );
    const options = await getAuditFilterOptions(superHeaders);
    assert.ok(options.events.some((event) => event.id === eventId));
    step = "safe-details-and-targets";
    const detail = await getAuditLogDetail(superHeaders, paginated[0].id);
    assert.equal(detail.target.label, reference);
    assert.equal(detail.target.href, `/admin/registrations/${registrationId}`);
    assert.equal(JSON.stringify(detail).includes(secret), false);
    assert.equal(JSON.stringify(first).includes(secret), false);
    const deletedDetail = await getAuditLogDetail(superHeaders, removed);
    assert.equal(deletedDetail.target.label, "Record permanently deleted");
    assert.equal(deletedDetail.target.href, null);
    assert.equal(deletedDetail.administrator, "Former administrator / system");
    assert.ok(
      (await getAuditLogDetail(superHeaders, exported)).context.some(
        (item) => item.label === "Exported records" && item.value === "7",
      ),
    );
    assert.equal(
      (await getAuditLogDetail(superHeaders, invited)).target.href,
      "/admin/admins",
    );
    assert.equal(
      (await getAuditLogDetail(superHeaders, accepted)).actorNote,
      "Inviting administrator",
    );
    assert.equal(
      JSON.stringify(await getAuditLogDetail(superHeaders, unknown)).includes(
        "UNRECOGNISED_PRIVATE_ACTION",
      ),
      false,
    );
    const response = await api(paginated[0].id, superHeaders);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    assert.equal((await api(randomUUID(), superHeaders)).status, 404);
    assert.equal((await api("invalid", superHeaders)).status, 400);
    step = "revoked-access";
    await db.adminProfile.update({
      where: { userId: users[0] },
      data: { active: false },
    });
    assert.equal((await api(paginated[0].id, superHeaders)).status, 403);
    console.log(
      "Activity log verified: super-admin authorization, revoked access, filters, stable pagination, Sri Lanka date boundaries, safe details, missing targets and metadata redaction.",
    );
  } finally {
    globalThis.fetch = savedFetch;
    const operationStep = step;
    step = "cleanup";
    try {
      await db.$transaction(
        async (tx) => {
          await tx.auditEvent.deleteMany({
            where: {
              OR: [{ id: { in: auditIds } }, { actorId: { in: users } }],
            },
          });
          await tx.adminInvitation.deleteMany({
            where: { id: { in: invitationIds } },
          });
          if (eventCreated) {
            await tx.sheetSyncJob.deleteMany({ where: { eventId } });
            await tx.registration.deleteMany({ where: { eventId } });
            await tx.eventEdition.delete({ where: { id: eventId } });
          }
          await tx.user.deleteMany({ where: { id: { in: users } } });
          await tx.rateLimitBucket.deleteMany({ where: { key: { in: keys } } });
        },
        { timeout: 30000, maxWait: 10000 },
      );
      step = operationStep;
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
    }),
  );
  process.exitCode = 1;
});
