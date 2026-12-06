import "server-only";
import { z } from "zod";
import type { Prisma } from "../../generated/prisma/client";
import { getDatabase } from "../db";
import { requireAdmin } from "../auth/permissions";
import { AppError } from "../http/errors";
import {
  auditActions,
  auditActionKeys,
  auditActionLabel,
  auditDateRange,
  auditFiltersSchema,
  type AuditFilters,
  type AuditLogEntry,
  type AuditLogDetail,
  type AuditTarget,
} from "../../shared/audit-log";

export const auditPageSize = 25;
const exportActions = [
  "REGISTRATIONS_EXPORT_REQUESTED",
  "REGISTRATIONS_EXPORTED",
];
const administratorActions = [
  "SUPER_ADMIN_PROVISIONED",
  "ADMIN_REACTIVATED",
  "ADMIN_DEACTIVATED",
  "ADMIN_INVITATION_ACCEPTED",
];
const invitationActions = [
  "ADMIN_INVITATION_CREATED",
  "ADMIN_INVITATION_REVOKED",
];
function registrationAction(action: string) {
  return (
    Object.hasOwn(auditActions, action) && action.startsWith("REGISTRATION_")
  );
}
function targetKind(action: string) {
  return registrationAction(action)
    ? "registration"
    : [...exportActions, "REGISTRATIONS_SHEETS_BACKFILL_REQUESTED"].includes(
          action,
        )
      ? "event"
      : administratorActions.includes(action)
        ? "administrator"
        : invitationActions.includes(action)
          ? "invitation"
          : "unknown";
}
function metadataObject(value: Prisma.JsonValue | null) {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value
    : {};
}
function metadataId(value: Prisma.JsonValue | undefined) {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,200}$/.test(value)
    ? value
    : null;
}
export function auditWhere(filters: AuditFilters): Prisma.AuditEventWhereInput {
  const parsed = auditFiltersSchema.safeParse(filters);
  if (!parsed.success)
    throw new AppError("INVALID_REQUEST", 400, "Check the activity filters.");
  const value = parsed.data;
  return {
    ...(value.actorId
      ? { actorId: value.actorId === "former" ? null : value.actorId }
      : {}),
    ...(value.action
      ? {
          action:
            value.action === "other"
              ? { notIn: auditActionKeys }
              : value.action,
        }
      : {}),
    ...(value.from || value.to ? { createdAt: auditDateRange(value) } : {}),
    ...(value.eventId
      ? {
          OR: [
            { action: { in: exportActions }, targetId: value.eventId },
            { metadata: { path: ["eventId"], equals: value.eventId } },
          ],
        }
      : {}),
  };
}

const rowSelect = {
  id: true,
  action: true,
  targetId: true,
  metadata: true,
  createdAt: true,
  actor: { select: { user: { select: { name: true } } } },
} satisfies Prisma.AuditEventSelect;
type AuditRow = Prisma.AuditEventGetPayload<{ select: typeof rowSelect }>;
type Subject = Pick<AuditRow, "action" | "targetId">;
const keyFor = (row: Subject) => `${targetKind(row.action)}:${row.targetId}`;
async function resolveTargets(
  tx: Prisma.TransactionClient,
  subjects: Subject[],
) {
  const ids = (kind: string) => [
    ...new Set(
      subjects
        .filter(
          (subject) => targetKind(subject.action) === kind && subject.targetId,
        )
        .map((subject) => subject.targetId!),
    ),
  ];
  const targets = new Map<string, AuditTarget>();
  const registrations = ids("registration");
  if (registrations.length)
    for (const record of await tx.registration.findMany({
      where: { id: { in: registrations } },
      select: { id: true, reference: true, deletedAt: true },
    })) {
      targets.set(`registration:${record.id}`, {
        label: record.reference,
        href: `/admin/registrations/${encodeURIComponent(record.id)}`,
        state: record.deletedAt ? "Currently in the bin" : "Currently active",
      });
    }
  const administrators = ids("administrator");
  if (administrators.length)
    for (const record of await tx.user.findMany({
      where: { id: { in: administrators } },
      select: { id: true, name: true },
    })) {
      targets.set(`administrator:${record.id}`, {
        label: record.name.slice(0, 160),
        href: "/admin/admins",
      });
    }
  const invitations = ids("invitation");
  if (invitations.length)
    for (const record of await tx.adminInvitation.findMany({
      where: { id: { in: invitations } },
      select: { id: true, email: true },
    })) {
      targets.set(`invitation:${record.id}`, {
        label: record.email.slice(0, 254),
        href: "/admin/admins",
      });
    }
  const events = ids("event");
  if (events.length)
    for (const record of await tx.eventEdition.findMany({
      where: { id: { in: events } },
      select: { id: true, name: true },
    })) {
      targets.set(`event:${record.id}`, {
        label: record.name.slice(0, 200),
        href: `/admin/registrations?eventId=${encodeURIComponent(record.id)}`,
      });
    }
  return targets;
}
function targetFor(
  row: Subject,
  targets: Map<string, AuditTarget>,
): AuditTarget {
  if (!row.targetId) return { label: "No linked record", href: null };
  const resolved = targets.get(keyFor(row));
  if (resolved) return resolved;
  const kind = targetKind(row.action);
  return {
    label:
      kind === "registration"
        ? "Record permanently deleted"
        : kind === "administrator"
          ? "Former administrator"
          : kind === "invitation"
            ? "Invitation no longer available"
            : kind === "event"
              ? "Event no longer available"
              : "No linked record",
    href: null,
  };
}
function entryFor(
  row: AuditRow,
  targets: Map<string, AuditTarget>,
): AuditLogEntry {
  return {
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    description: auditActionLabel(row.action),
    administrator:
      row.actor?.user.name.slice(0, 160) || "Former administrator / system",
    actorNote:
      row.action === "ADMIN_INVITATION_ACCEPTED"
        ? "Inviting administrator"
        : null,
    target: targetFor(row, targets),
  };
}

export function safeAuditContext(
  action: string,
  metadata: Prisma.JsonValue | null,
) {
  const context: { label: string; value: string }[] = [];
  const data = metadataObject(metadata);
  if (exportActions.includes(action)) {
    if (data.scope === "all" || data.scope === "filtered")
      context.push({
        label: "Export scope",
        value:
          data.scope === "all"
            ? "All active event registrations"
            : "Filtered active registrations",
      });
    if (
      typeof data.count === "number" &&
      Number.isSafeInteger(data.count) &&
      data.count >= 0
    )
      context.push({
        label: "Exported records",
        value: data.count.toLocaleString("en"),
      });
    const filterLabels: Record<string, string> = {
      eventId: "Event",
      q: "Search",
      institution: "Institution",
      faculty: "Faculty",
      degree: "Degree",
      academicYear: "Academic year",
      position: "Career position",
      opportunity: "Opportunity type",
      verified: "Email verification",
      status: "Registration view",
    };
    if (Array.isArray(data.filterFields)) {
      const fields = [
        ...new Set(
          data.filterFields
            .filter(
              (field): field is string =>
                typeof field === "string" && Object.hasOwn(filterLabels, field),
            )
            .map((field) => filterLabels[field]),
        ),
      ];
      if (fields.length)
        context.push({
          label: "Applied filter types",
          value: fields.join(", "),
        });
    }
  }
  if (action === "ADMIN_INVITATION_ACCEPTED")
    context.push({
      label: "Administrator attribution",
      value:
        "The recorded administrator is the inviter, not the person who accepted the invitation.",
    });
  if (
    action === "REGISTRATIONS_SHEETS_BACKFILL_REQUESTED" &&
    typeof data.count === "number" &&
    Number.isSafeInteger(data.count) &&
    data.count >= 0
  )
    context.push({
      label: "Queued records",
      value: data.count.toLocaleString("en"),
    });
  return context;
}

export async function getAuditLogList(headers: Headers, filters: AuditFilters) {
  await requireAdmin(headers, "audit:read");
  const where = auditWhere(filters);
  const requestedPage = auditFiltersSchema.parse(filters).page;
  return getDatabase().$transaction(
    async (tx) => {
      const total = await tx.auditEvent.count({ where });
      const totalPages = Math.max(1, Math.ceil(total / auditPageSize));
      const page = Math.min(requestedPage, totalPages);
      const rows = await tx.auditEvent.findMany({
        where,
        select: rowSelect,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * auditPageSize,
        take: auditPageSize,
      });
      const targets = await resolveTargets(tx, rows);
      return {
        rows: rows.map((row) => entryFor(row, targets)),
        total,
        page,
        pageSize: auditPageSize,
        totalPages,
      };
    },
    { isolationLevel: "RepeatableRead", timeout: 20000, maxWait: 10000 },
  );
}
export async function getAuditFilterOptions(headers: Headers) {
  await requireAdmin(headers, "audit:read");
  const db = getDatabase();
  const [administrators, events] = await Promise.all([
    db.adminProfile.findMany({
      select: { userId: true, user: { select: { name: true } } },
      orderBy: { user: { name: "asc" } },
    }),
    db.eventEdition.findMany({
      select: { id: true, name: true },
      orderBy: [{ year: "desc" }, { name: "asc" }],
    }),
  ]);
  return {
    administrators: administrators.map((actor) => ({
      id: actor.userId,
      name: actor.user.name.slice(0, 160),
    })),
    events: events.map((event) => ({
      id: event.id,
      name: event.name.slice(0, 200),
    })),
  };
}
export async function getAuditLogDetail(
  headers: Headers,
  id: string,
): Promise<AuditLogDetail> {
  await requireAdmin(headers, "audit:read");
  if (!z.uuid().safeParse(id).success)
    throw new AppError("INVALID_REQUEST", 400, "Invalid activity record.");
  return getDatabase().$transaction(
    async (tx) => {
      const row = await tx.auditEvent.findUnique({
        where: { id },
        select: rowSelect,
      });
      if (!row)
        throw new AppError(
          "INVALID_REQUEST",
          404,
          "This activity record was not found.",
        );
      const data = metadataObject(row.metadata);
      const relatedSubjects: { label: string; subject: Subject }[] = [];
      if (registrationAction(row.action))
        for (const [field, label] of [
          ["activeRegistrationId", "Kept active registration"],
          ["replacedRegistrationId", "Registration moved to the bin"],
          ["restoredRegistrationId", "Restored registration"],
        ]) {
          const relatedId = metadataId(data[field]);
          if (relatedId)
            relatedSubjects.push({
              label,
              subject: { action: "REGISTRATION_RESTORED", targetId: relatedId },
            });
        }
      const eventId = registrationAction(row.action)
        ? metadataId(data.eventId)
        : null;
      if (eventId)
        relatedSubjects.push({
          label: "Event",
          subject: { action: "REGISTRATIONS_EXPORTED", targetId: eventId },
        });
      const targets = await resolveTargets(tx, [
        row,
        ...relatedSubjects.map((item) => item.subject),
      ]);
      return {
        ...entryFor(row, targets),
        outcome:
          row.action === "REGISTRATIONS_EXPORT_REQUESTED"
            ? "Requested; completion is recorded separately"
            : Object.hasOwn(auditActions, row.action)
              ? "Completed"
              : "Recorded",
        context: safeAuditContext(row.action, row.metadata),
        related: relatedSubjects.map((item) => ({
          label: item.label,
          target: targetFor(item.subject, targets),
        })),
      };
    },
    { isolationLevel: "RepeatableRead", timeout: 20000, maxWait: 10000 },
  );
}
