import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { randomUUID } from "node:crypto";
import {
  emptyDraft,
  hasRegistrationInput,
  draftPayload,
  readDraft,
  registrationEnvelope,
} from "../src/shared/registration-form";
import { registrationDataSchema } from "../src/shared/registration-data";
import {
  createReceipt,
  readReceipt,
  receiptLifetime,
} from "../src/server/registrations/receipt";
import { registrationSettings } from "../src/server/registrations/config";
import { site } from "../src/config/site";
const original = { ...process.env };
afterEach(() => {
  for (const key of Object.keys(process.env))
    if (!(key in original)) delete process.env[key];
  Object.assign(process.env, original);
});
function draft() {
  const data = emptyDraft("test-notice");
  Object.assign(data.personal, {
    fullName: "Example Candidate",
    email: " EXAMPLE@example.org ",
    phone: "+94 (77) 123-4567",
    districtId: "district-colombo",
  });
  Object.assign(data.academic, {
    institutionName: "Example institution",
    facultyName: "Example faculty",
    degreeName: "Example programme",
    academicYearId: "year-graduate",
    graduationYear: String(new Date().getUTCFullYear()),
  });
  Object.assign(data.preferences, {
    positionIds: ["software-engineer"],
    firstPreferencePositionId: "software-engineer",
    opportunityIds: ["internship"],
  });
  Object.assign(data.additional, {
    referralSourceId: "referral-social",
    accurate: true,
    privacyAgreed: true,
    updates: false,
  });
  return data;
}
test("form conversion supports optional URLs/GPA, normalizes contact details and optional updates", () => {
  const result = registrationDataSchema.parse(draftPayload(draft()));
  assert.equal(result.personal.email, "example@example.org");
  assert.equal(result.personal.phone, "+94771234567");
  assert.equal(result.academic.gpa, undefined);
  assert.equal(result.additional.updates, false);
  const invalid = draft();
  invalid.academic.graduationYear = "";
  assert.equal(
    registrationDataSchema.safeParse(draftPayload(invalid)).success,
    false,
  );
});
test("graduate years, GPA bounds and first preference have targeted validation errors", () => {
  const data = draft();
  data.academic.graduationYear = String(new Date().getUTCFullYear() + 1);
  const result = registrationDataSchema.safeParse(draftPayload(data));
  assert.equal(result.success, false);
  if (!result.success)
    assert.ok(
      result.error.issues.some(
        (i) => i.path.join(".") === "academic.graduationYear",
      ),
    );
  data.academic.graduationYear = String(new Date().getUTCFullYear());
  data.academic.gpa = "100";
  assert.equal(
    registrationDataSchema.safeParse(draftPayload(data)).success,
    false,
  );
  data.academic.gpa = "";
  data.preferences.firstPreferencePositionId = "data-analyst";
  assert.equal(
    registrationDataSchema.safeParse(draftPayload(data)).success,
    false,
  );
});
test("draft restore validates shape, age and event and resets mandatory confirmations", () => {
  const saved = {
    version: 1,
    eventId: "event",
    savedAt: 1000,
    step: 2,
    values: draft(),
    attempt: { key: randomUUID(), payload: "{}" },
  };
  const raw = JSON.stringify(saved);
  const restored = readDraft(raw, "event", "updated-notice", 2000)!;
  assert.equal(restored.step, 2);
  assert.equal(restored.values.additional.privacyAgreed, false);
  assert.equal(restored.values.additional.accurate, false);
  assert.equal(restored.values.additional.privacyVersion, "updated-notice");
  assert.equal(readDraft(raw, "other", "notice", 2000), null);
  assert.equal(readDraft(raw, "event", "notice", 1000 + 86400001), null);
  assert.equal(readDraft(raw, "event", "notice", 999), null);
  assert.equal(readDraft("bad JSON", "event", "notice"), null);
  assert.equal(
    readDraft(
      JSON.stringify({ ...saved, turnstileToken: "not-stored" }),
      "event",
      "notice",
      2000,
    ),
    null,
  );
});
test("receipt signatures reject tampering, expiration, cross-event and reference guessing", () => {
  process.env.REGISTRATION_RECEIPT_SECRET = "r".repeat(32);
  const reference = "EXPO-2027-" + "A".repeat(32);
  const token = createReceipt(reference, "event", 100000);
  assert.deepEqual(readReceipt(token, "event", 100001), { reference });
  assert.equal(readReceipt(token, "other", 100001), null);
  assert.equal(
    readReceipt(token, "event", 100000 + receiptLifetime * 1000),
    null,
  );
  assert.equal(readReceipt(token + "!", "event", 100001), null);
  assert.equal(readReceipt(reference, "event", 100001), null);
  const parts = token.split(".");
  const forged =
    Buffer.from(
      JSON.stringify({
        v: 1,
        reference: reference.replace("A", "B"),
        eventId: "event",
        exp: 1000,
      }),
    ).toString("base64url") +
    "." +
    parts[1];
  assert.equal(readReceipt(forged, "event", 100001), null);
  process.env.REGISTRATION_RECEIPT_SECRET = "s".repeat(32);
  assert.equal(readReceipt(token, "event", 100001), null);
});
test("registration envelopes require fresh challenge and idempotency key", () => {
  const input = {
    data: draftPayload(draft()),
    idempotencyKey: randomUUID(),
    turnstileToken: "test-token",
  };
  assert.equal(registrationEnvelope.safeParse(input).success, true);
  assert.equal(
    registrationEnvelope.safeParse({ ...input, turnstileToken: "" }).success,
    false,
  );
  assert.equal(
    registrationEnvelope.safeParse({ ...input, idempotencyKey: "invalid" })
      .success,
    false,
  );
  assert.equal(
    registrationEnvelope.safeParse({ ...input, eventId: "attacker-event" })
      .success,
    false,
  );
});
test("development registration preview cannot enable production registration", () => {
  process.env.NEXT_PUBLIC_APP_URL = "https://industrialweek.example.org";
  process.env.REGISTRATION_DEV_PREVIEW = "true";
  Object.assign(process.env, { NODE_ENV: "production" });
  const wasOpen = site.registrationOpen;
  try {
    site.registrationOpen = false;
    assert.equal(registrationSettings().enabled, false);
    site.registrationOpen = true;
    assert.equal(registrationSettings().enabled, true);
  } finally {
    site.registrationOpen = wasOpen;
  }
  Object.assign(process.env, { NODE_ENV: "development" });
  assert.equal(registrationSettings().enabled, true);
});

test("database outages return a redacted failure without a success receipt", async () => {
  Object.assign(process.env, {
    NODE_ENV: "test",
    NEXT_PUBLIC_APP_URL: "http://localhost:3000",
    REGISTRATION_DEV_PREVIEW: "true",
    DATABASE_URL: "postgresql://example:placeholder@localhost/test",
    REGISTRATION_RECEIPT_SECRET: "r".repeat(32),
    RATE_LIMIT_SECRET: "s".repeat(32),
  });
  delete process.env.DATABASE_CA_CERT_FILE;
  const { getDatabase } = await import("../src/server/db");
  const { handleRegistration } =
    await import("../src/server/registrations/handler");
  const db = getDatabase();
  const originalQuery = db.$queryRaw;
  db.$queryRaw = (async () => {
    throw new Error("Sensitive database failure");
  }) as typeof db.$queryRaw;
  try {
    const response = await handleRegistration(
      new Request("http://localhost:3000/api/registrations", {
        method: "POST",
        headers: {
          Origin: "http://localhost:3000",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          data: draftPayload(draft()),
          idempotencyKey: randomUUID(),
          turnstileToken: "fixture-token",
        }),
      }),
    );
    assert.equal(response.status, 503);
    assert.equal(response.headers.has("set-cookie"), false);
    const value = await response.text();
    assert.ok(!value.includes("Sensitive database failure"));
    assert.ok(!value.includes('"reference"'));
  } finally {
    db.$queryRaw = originalQuery;
    await db.$disconnect();
  }
});

test("GPA precision matches database storage without silently rounding", () => {
  const values = draft();
  values.academic.gpa = "3.14";
  assert.equal(
    registrationDataSchema.safeParse(draftPayload(values)).success,
    true,
  );
  values.academic.gpa = "3.141";
  assert.equal(
    registrationDataSchema.safeParse(draftPayload(values)).success,
    false,
  );
  values.academic.gpa = "0";
  assert.equal(
    registrationDataSchema.safeParse(draftPayload(values)).success,
    true,
  );
  values.academic.gpa = "100";
  assert.equal(
    registrationDataSchema.safeParse(draftPayload(values)).success,
    false,
  );
});

test("an untouched country-code prefix does not trigger a leave warning, while user input does", () => {
  const values = emptyDraft("test-notice");
  assert.equal(values.additional.updates, true);
  assert.equal(hasRegistrationInput(values), false);
  values.additional.updates = false;
  assert.equal(hasRegistrationInput(values), true);
  values.additional.updates = true;
  values.personal.phone = "+94  ";
  assert.equal(hasRegistrationInput(values), false);
  values.personal.phone = "+9477";
  assert.equal(hasRegistrationInput(values), true);
  const optional = emptyDraft("test-notice");
  optional.academic.specialization = "Computing";
  assert.equal(hasRegistrationInput(optional), true);
  const selected = emptyDraft("test-notice");
  selected.preferences.positionIds = ["software-engineer"];
  assert.equal(hasRegistrationInput(selected), true);
});

test("registration rejects wrong types, overlong inputs, unknown fields and invalid numeric ranges", () => {
  const base = registrationDataSchema.parse(draftPayload(draft()));
  for (const graduationYear of [1949, 2201, 2026.5, NaN, Infinity, "2026"]) {
    assert.equal(
      registrationDataSchema.safeParse({
        ...base,
        academic: {
          ...base.academic,
          academicYearId: "year-other",
          graduationYear,
        },
      }).success,
      false,
    );
  }
  for (const gpa of [-0.01, 99.01, 3.141, NaN, Infinity, "3.5"]) {
    assert.equal(
      registrationDataSchema.safeParse({
        ...base,
        academic: { ...base.academic, gpa },
      }).success,
      false,
    );
  }
  for (const [field, value] of [
    ["fullName", " ".repeat(8)],
    ["fullName", "x".repeat(201)],
    ["email", "invalid"],
    ["phone", "+94"],
    ["phone", "1".repeat(16)],
    ["phone", "+94\n771234567"],
    ["phone", "call-me"],
  ]) {
    assert.equal(
      registrationDataSchema.safeParse({
        ...base,
        personal: { ...base.personal, [field]: value },
      }).success,
      false,
      field,
    );
  }
  assert.equal(
    registrationDataSchema.safeParse({ ...base, role: "SUPER_ADMIN" }).success,
    false,
  );
  assert.equal(
    registrationDataSchema.safeParse({
      ...base,
      personal: { ...base.personal, admin: true },
    }).success,
    false,
  );
  for (const field of ["accurate", "privacyAgreed", "updates"]) {
    assert.equal(
      registrationDataSchema.safeParse({
        ...base,
        additional: { ...base.additional, [field]: "true" },
      }).success,
      false,
    );
  }
});

test("profile URLs reject unsafe schemes, credentials and embedded whitespace", () => {
  const base = registrationDataSchema.parse(draftPayload(draft()));
  for (const field of ["linkedInUrl", "portfolioUrl"]) {
    for (const value of [
      "javascript:alert(1)",
      "https:example.org",
      "data:text/html,test",
      "ftp://example.org/file",
      "https://user:secret@example.org",
      "https://example.org/a\nb",
      "https://example.org/a b",
      "https://example.org/" + "x".repeat(2048),
    ]) {
      assert.equal(
        registrationDataSchema.safeParse({
          ...base,
          personal: { ...base.personal, [field]: value },
        }).success,
        false,
      );
    }
    assert.equal(
      registrationDataSchema.safeParse({
        ...base,
        personal: {
          ...base.personal,
          [field]: "https://example.org/profile?one=1&two=2",
        },
      }).success,
      true,
    );
  }
});

test("single-line text preserves Unicode and punctuation but rejects control characters", () => {
  const base = registrationDataSchema.parse(draftPayload(draft()));
  assert.equal(
    registrationDataSchema.safeParse({
      ...base,
      personal: { ...base.personal, fullName: "සිංහල தமிழ் O’Connor-Smith" },
    }).success,
    true,
  );
  for (const control of ["\u0000", "\n", "\t", "\u007f", "\u0085"]) {
    assert.equal(
      registrationDataSchema.safeParse({
        ...base,
        personal: {
          ...base.personal,
          fullName: "Example" + control + "Candidate",
        },
      }).success,
      false,
    );
    assert.equal(
      registrationDataSchema.safeParse({
        ...base,
        academic: {
          ...base.academic,
          specialization: "Data" + control + "Science",
        },
      }).success,
      false,
    );
  }
});

test("selection counts, Other values and first preference cannot bypass shared validation", () => {
  const base = registrationDataSchema.parse(draftPayload(draft()));
  for (const patch of [
    { positionIds: [] },
    { positionIds: Array(41).fill("software-engineer") },
    { opportunityIds: [] },
    { opportunityIds: Array(8).fill("internship") },
    { firstPreferencePositionId: "unselected" },
    {
      positionIds: ["other"],
      firstPreferencePositionId: "other",
      otherPosition: "   ",
    },
  ])
    assert.equal(
      registrationDataSchema.safeParse({
        ...base,
        preferences: { ...base.preferences, ...patch },
      }).success,
      false,
    );
  assert.equal(
    registrationDataSchema.safeParse({
      ...base,
      additional: {
        ...base.additional,
        referralSourceId: "referral-other",
        referralOther: " ",
      },
    }).success,
    false,
  );
  assert.equal(
    registrationDataSchema.safeParse({
      ...base,
      additional: { ...base.additional, accurate: false },
    }).success,
    false,
  );
  assert.equal(
    registrationDataSchema.safeParse({
      ...base,
      additional: { ...base.additional, privacyAgreed: false },
    }).success,
    false,
  );
});

test("browser numeric conversion rejects hexadecimal, scientific notation and fractional years", () => {
  for (const value of ["0x7ea", "2.026e3", "2026.0", "2026.5", ""]) {
    const values = draft();
    values.academic.graduationYear = value;
    assert.equal(
      registrationDataSchema.safeParse(draftPayload(values)).success,
      false,
    );
  }
  for (const value of ["0x4", "3e0", "3.141"]) {
    const values = draft();
    values.academic.gpa = value;
    assert.equal(
      registrationDataSchema.safeParse(draftPayload(values)).success,
      false,
    );
  }
});

test("ordinary decimal GPA forms remain accepted", () => {
  for (const value of [".5", "0.50", "3.", "3.00"]) {
    const values = draft();
    values.academic.gpa = value;
    assert.equal(
      registrationDataSchema.safeParse(draftPayload(values)).success,
      true,
    );
  }
});

test("invalid public registration requests fail before database or challenge work", async () => {
  const { handleRegistration } =
    await import("../src/server/registrations/handler");
  Object.assign(process.env, {
    NEXT_PUBLIC_APP_URL: "http://localhost:3000",
    REGISTRATION_DEV_PREVIEW: "true",
    DATABASE_URL: "postgresql://example:placeholder@127.0.0.1:1/unreachable",
  });
  const base = registrationDataSchema.parse(draftPayload(draft()));
  const response = await handleRegistration(
    new Request("http://localhost:3000/api/registrations", {
      method: "POST",
      headers: {
        origin: "http://localhost:3000",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        data: { ...base, academic: { ...base.academic, gpa: 100 } },
        idempotencyKey: randomUUID(),
        turnstileToken: "invalid-token",
      }),
    }),
  );
  assert.equal(response.status, 400);
  const result = await response.json();
  assert.equal(result.error.code, "INVALID_REQUEST");
  assert.ok(result.error.fieldErrors["academic.gpa"]);
});
