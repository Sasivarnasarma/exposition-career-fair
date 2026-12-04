import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseAuditFilters,
  auditFilterParams,
  auditDateRange,
  auditActionLabel,
  auditActionKeys,
} from "../src/shared/audit-log";
import { auditWhere, safeAuditContext } from "../src/server/admin/audit-log";
import { canAdmin } from "../src/shared/admin-policy";

test("activity access is reserved for active super administrators", () => {
  assert.equal(
    canAdmin({ role: "SUPER_ADMIN", active: true }, "audit:read"),
    true,
  );
  for (const profile of [
    null,
    { role: "ADMIN", active: true },
    { role: "SUPER_ADMIN", active: false },
    { role: "UNKNOWN", active: true },
  ])
    assert.equal(canAdmin(profile, "audit:read"), false);
});

test("activity filters reject invalid ranges, calendar dates and duplicate query parameters", () => {
  assert.deepEqual(parseAuditFilters(new URLSearchParams()), { page: 1 });
  for (const query of [
    "from=2027-02-29",
    "from=2027-02-30",
    "to=2027-13-01",
    "from=2027-01-03&to=2027-01-02",
    "from=2027-01-01&from=2027-01-02",
    "action=UNKNOWN",
    "page=0",
    "page=1.5",
    "page=100001",
    "actorId=invalid%2Fid",
  ])
    assert.throws(() => parseAuditFilters(new URLSearchParams(query)), query);
  assert.equal(parseAuditFilters({ from: "2028-02-29" }).from, "2028-02-29");
});

test("selected end dates include the full Sri Lanka day without including the next day", () => {
  const range = auditDateRange({ from: "2027-01-01", to: "2027-01-01" });
  assert.equal(range.gte?.toISOString(), "2026-12-31T18:30:00.000Z");
  assert.equal(range.lt?.toISOString(), "2027-01-01T18:30:00.000Z");
});

test("activity queries combine action, actor, event and date filters and pagination preserves them", () => {
  const filters = parseAuditFilters(
    new URLSearchParams(
      "from=2027-01-01&to=2027-01-03&actorId=former&eventId=issue-22-2027&action=REGISTRATION_DELETED&page=2",
    ),
  );
  const where = auditWhere(filters);
  assert.equal(where.actorId, null);
  assert.equal(where.action, "REGISTRATION_DELETED");
  assert.deepEqual(where.OR?.[1], {
    metadata: { path: ["eventId"], equals: "issue-22-2027" },
  });
  assert.equal(auditFilterParams(filters).get("page"), "2");
  assert.equal(auditFilterParams({ ...filters, page: 1 }).has("page"), false);
  assert.equal(auditFilterParams(filters).get("eventId"), "issue-22-2027");
  assert.deepEqual(auditWhere({ action: "other", page: 1 }).action, {
    notIn: auditActionKeys,
  });
});

test("audit details only expose known context and never arbitrary metadata", () => {
  const secret = "example-private-token";
  const context = safeAuditContext("REGISTRATIONS_EXPORTED", {
    scope: "filtered",
    count: 12,
    filterFields: ["q", "institution", "q", "password", secret],
    password: secret,
    token: secret,
    email: "private@example.org",
    nested: { value: secret },
  });
  assert.deepEqual(context, [
    { label: "Export scope", value: "Filtered active registrations" },
    { label: "Exported records", value: "12" },
    { label: "Applied filter types", value: "Search, Institution" },
  ]);
  assert.equal(JSON.stringify(context).includes(secret), false);
  assert.deepEqual(
    safeAuditContext("UNKNOWN", { token: secret, scope: "all" }),
    [],
  );
  assert.deepEqual(
    safeAuditContext("REGISTRATIONS_EXPORTED", { scope: "secret", count: -1 }),
    [],
  );
  assert.equal(
    auditActionLabel("unknown-private-value"),
    "Other recorded activity",
  );
  assert.match(
    safeAuditContext("ADMIN_INVITATION_ACCEPTED", null)[0].value,
    /inviter/,
  );
});
