import { z } from "zod";

export const auditActions = {
  SUPER_ADMIN_PROVISIONED: "Provisioned a super administrator",
  ADMIN_INVITATION_CREATED: "Created an organiser invitation",
  ADMIN_INVITATION_ACCEPTED: "An organiser invitation was accepted",
  ADMIN_INVITATION_REVOKED: "Revoked an organiser invitation",
  ADMIN_REACTIVATED: "Reactivated an administrator",
  ADMIN_DEACTIVATED: "Deactivated an administrator",
  REGISTRATIONS_EXPORT_REQUESTED: "Requested a CSV export",
  REGISTRATIONS_EXPORTED: "Completed a CSV export",
  REGISTRATIONS_SHEETS_BACKFILL_REQUESTED:
    "Queued existing registrations for Google Sheets",
  REGISTRATION_SHEET_SYNC_RETRIED: "Retried a Google Sheets sync",
  REGISTRATION_SHEET_SYNC_REQUESTED:
    "Requested an immediate Google Sheets sync",
  REGISTRATION_DELETED: "Moved a registration to the bin",
  REGISTRATION_RESTORED: "Restored a registration",
  REGISTRATION_RESTORED_REPLACING_ACTIVE:
    "Restored an older registration, replacing the active one",
  REGISTRATION_RESTORE_CONFLICT_KEPT_ACTIVE:
    "Kept the current registration during a restore conflict",
  REGISTRATION_PERMANENTLY_DELETED: "Permanently deleted a registration",
} as const;
export type AuditAction = keyof typeof auditActions;
export const auditActionKeys = Object.keys(auditActions) as AuditAction[];
export function auditActionLabel(action: string) {
  return Object.hasOwn(auditActions, action)
    ? auditActions[action as AuditAction]
    : "Other recorded activity";
}

const optionalId = (max: number) =>
  z.preprocess(
    (value) => (value === "" ? undefined : value),
    z
      .string()
      .trim()
      .min(1)
      .max(max)
      .regex(/^[A-Za-z0-9_-]+$/)
      .optional(),
  );
const date = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine((value) => {
      const parsed = new Date(`${value}T00:00:00Z`);
      return (
        !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === value &&
        value >= "0001-01-01" &&
        value <= "9999-12-31"
      );
    }, "Use a valid calendar date.")
    .optional(),
);
const filterFields = [
  "from",
  "to",
  "actorId",
  "action",
  "eventId",
  "page",
] as const;
export const auditFiltersSchema = z
  .object({
    from: date,
    to: date,
    actorId: optionalId(200),
    eventId: optionalId(120),
    action: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.enum([...auditActionKeys, "other"]).optional(),
    ),
    page: z.preprocess(
      (value) => (value === undefined || value === "" ? 1 : value),
      z.coerce.number().int().min(1).max(100000),
    ),
  })
  .superRefine((value, context) => {
    if (value.from && value.to && value.from > value.to)
      context.addIssue({
        code: "custom",
        path: ["to"],
        message: "The end date must be on or after the start date.",
      });
  });
export type AuditFilters = z.infer<typeof auditFiltersSchema>;
export function parseAuditFilters(
  input: URLSearchParams | Record<string, string | string[] | undefined>,
): AuditFilters {
  const values: Record<string, unknown> = {};
  for (const key of filterFields) {
    const value =
      input instanceof URLSearchParams ? input.getAll(key) : input[key];
    if (Array.isArray(value)) {
      if (value.length > 1)
        throw new Error("Provide each activity filter only once.");
      values[key] = value[0];
    } else values[key] = value;
  }
  const parsed = auditFiltersSchema.safeParse(values);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue?.path[0];
    if (issue?.code === "custom") throw new Error(issue.message);
    const messages: Record<string, string> = {
      from: "Use a valid start date in YYYY-MM-DD format.",
      to: "Use a valid end date in YYYY-MM-DD format.",
      actorId: "Choose a valid administrator.",
      action: "Choose a valid activity action.",
      eventId: "Choose a valid event.",
      page: "Choose a valid page number.",
    };
    throw new Error(
      typeof field === "string"
        ? messages[field] || "Check the activity filters."
        : "Check the activity filters.",
    );
  }
  return Object.fromEntries(
    Object.entries(parsed.data).filter(([, value]) => value !== undefined),
  ) as AuditFilters;
}
export function auditFilterParams(filters: Partial<AuditFilters>) {
  const params = new URLSearchParams();
  for (const key of filterFields) {
    const value = filters[key];
    if (value !== undefined && !(key === "page" && value === 1))
      params.set(key, String(value));
  }
  return params;
}
export function auditDateRange(filters: Pick<AuditFilters, "from" | "to">) {
  return {
    ...(filters.from
      ? { gte: new Date(`${filters.from}T00:00:00+05:30`) }
      : {}),
    ...(filters.to
      ? { lt: new Date(Date.parse(`${filters.to}T00:00:00+05:30`) + 86400000) }
      : {}),
  };
}
export type AuditTarget = {
  label: string;
  href: string | null;
  state?: string;
};
export type AuditLogEntry = {
  id: string;
  createdAt: string;
  description: string;
  administrator: string;
  actorNote: string | null;
  target: AuditTarget;
};
export type AuditLogDetail = AuditLogEntry & {
  outcome: string;
  context: { label: string; value: string }[];
  related: { label: string; target: AuditTarget }[];
};
export function formatAuditTime(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Colombo",
  }).format(new Date(value));
}
