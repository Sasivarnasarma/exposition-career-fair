import assert from "node:assert/strict";
import { test } from "node:test";
import { registrationLifecycleSchema } from "../src/server/admin/registration-lifecycle";
import { canAdmin } from "../src/shared/admin-policy";
import { candidateWhere } from "../src/server/admin/candidates";
import { parseAdminFilters } from "../src/shared/admin-filters";
import { exportFilters } from "../src/server/admin/csv";

test("registration management permissions allow admins but reserve permanent deletion", () => {
  for (const role of ["ADMIN", "SUPER_ADMIN"]) {
    assert.equal(
      canAdmin({ role, active: true }, "registrations:manage"),
      true,
    );
    assert.equal(
      canAdmin({ role, active: false }, "registrations:manage"),
      false,
    );
  }
  assert.equal(
    canAdmin({ role: "ADMIN", active: true }, "registrations:purge"),
    false,
  );
  assert.equal(
    canAdmin({ role: "SUPER_ADMIN", active: true }, "registrations:purge"),
    true,
  );
});

test("conflict decisions require the exact reviewed active record and reject unrelated fields", () => {
  const reference = "EXPO-2027-EXAMPLE";
  const expectedActiveId = "d0b21d5e-335f-4d6c-9c43-16aef6e4f74c";
  for (const action of ["replace", "keep-current"]) {
    assert.equal(
      registrationLifecycleSchema.safeParse({ action, reference }).success,
      false,
    );
    assert.equal(
      registrationLifecycleSchema.safeParse({
        action,
        reference,
        expectedActiveId,
      }).success,
      true,
    );
  }
  for (const action of ["trash", "restore", "purge"]) {
    assert.equal(
      registrationLifecycleSchema.safeParse({ action, reference }).success,
      true,
    );
    assert.equal(
      registrationLifecycleSchema.safeParse({
        action,
        reference,
        expectedActiveId,
      }).success,
      false,
    );
  }
  assert.equal(
    registrationLifecycleSchema.safeParse({
      action: "trash",
      reference,
      role: "SUPER_ADMIN",
    }).success,
    false,
  );
});

test("active queries exclude bin records and exports reject the bin for either scope", () => {
  assert.equal(candidateWhere(parseAdminFilters({})).deletedAt, null);
  assert.deepEqual(
    candidateWhere(parseAdminFilters({ status: "bin" })).deletedAt,
    { not: null },
  );
  assert.throws(() => parseAdminFilters({ status: "other" }));
  for (const scope of ["all", "filtered"])
    assert.throws(() =>
      exportFilters(new URLSearchParams({ scope, status: "bin" })),
    );
});
