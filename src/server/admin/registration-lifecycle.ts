import "server-only";
import { z } from "zod";
import type { Prisma } from "../../generated/prisma/client";
import { getDatabase } from "../db";
import { requireAdmin } from "../auth/permissions";
import { AppError } from "../http/errors";
import { lockAdminLifecycle } from "./lifecycle-lock";
import { lockRegistrationEmail } from "../registrations/lifecycle-lock";
import { candidateDetailSelect } from "./candidates";
import { queueSheetSync } from "../sheets/queue";

export const registrationLifecycleSchema = z
  .object({
    action: z.enum(["trash", "restore", "replace", "keep-current", "purge"]),
    reference: z.string().min(1).max(100),
    expectedActiveId: z.uuid().optional(),
  })
  .strict()
  .superRefine((value, context) => {
    if (
      ["replace", "keep-current"].includes(value.action) &&
      !value.expectedActiveId
    )
      context.addIssue({
        code: "custom",
        path: ["expectedActiveId"],
        message: "Review the current registration before choosing a record.",
      });
    if (
      !["replace", "keep-current"].includes(value.action) &&
      value.expectedActiveId
    )
      context.addIssue({
        code: "custom",
        path: ["expectedActiveId"],
        message: "This action does not accept a conflict selection.",
      });
  });
export type RegistrationLifecycleInput = z.infer<
  typeof registrationLifecycleSchema
>;

async function trashRecord(
  tx: Prisma.TransactionClient,
  id: string,
  actorId: string,
) {
  const now = new Date();
  const registration = await tx.registration.update({
    where: { id },
    data: { deletedAt: now, deletedById: actorId },
  });
  await queueSheetSync(tx, id, registration.eventId);
  await tx.candidateVerification.updateMany({
    where: { registrationId: id, revokedAt: null },
    data: { revokedAt: now },
  });
  await tx.emailJob.updateMany({
    where: {
      registrationId: id,
      state: { in: ["PENDING", "PROCESSING", "FAILED"] },
    },
    data: {
      state: "CANCELLED",
      payloadCiphertext: null,
      lockedAt: null,
      leaseToken: null,
      lastErrorCode: "REGISTRATION_DELETED",
    },
  });
}

export async function changeRegistrationState(
  headers: Headers,
  id: string,
  input: unknown,
) {
  const parsed = registrationLifecycleSchema.safeParse(input);
  if (!z.uuid().safeParse(id).success || !parsed.success)
    throw new AppError(
      "INVALID_REQUEST",
      400,
      "Please check the registration action.",
    );
  const data = parsed.data;
  const actor = await requireAdmin(
    headers,
    data.action === "purge" ? "registrations:purge" : "registrations:manage",
  );
  try {
    return await getDatabase().$transaction(
      async (tx) => {
        await lockAdminLifecycle(tx);
        const profile = await tx.adminProfile.findUnique({
          where: { userId: actor.userId },
        });
        if (
          !profile?.active ||
          !["ADMIN", "SUPER_ADMIN"].includes(profile.role) ||
          (data.action === "purge" && profile.role !== "SUPER_ADMIN")
        )
          throw new AppError(
            "FORBIDDEN",
            403,
            "You do not have access to this registration action.",
          );
        const initial = await tx.registration.findUnique({
          where: { id },
          select: { eventId: true, email: true },
        });
        if (!initial)
          throw new AppError(
            "INVALID_REQUEST",
            404,
            "This registration was not found.",
          );
        await lockRegistrationEmail(tx, initial.eventId, initial.email);
        await tx.$queryRaw`SELECT "id" FROM "Registration" WHERE "id"=${id} FOR UPDATE`;
        const record = await tx.registration.findUniqueOrThrow({
          where: { id },
        });
        if (record.reference !== data.reference)
          throw new AppError(
            "CONFLICT",
            409,
            "The registration reference does not match. Reload the record and try again.",
          );
        const audit = (action: string, metadata?: Prisma.InputJsonObject) =>
          tx.auditEvent.create({
            data: {
              actorId: actor.userId,
              targetId: id,
              action,
              metadata: { eventId: record.eventId, ...metadata },
            },
          });

        if (data.action === "trash") {
          if (record.deletedAt)
            throw new AppError(
              "CONFLICT",
              409,
              "This registration is already in the bin.",
            );
          await trashRecord(tx, id, actor.userId);
          await audit("REGISTRATION_DELETED");
          return { success: true, state: "bin" as const };
        }
        if (!record.deletedAt)
          throw new AppError(
            "CONFLICT",
            409,
            "This registration is active. Refresh the record before continuing.",
          );
        if (data.action === "purge") {
          await queueSheetSync(tx, id, record.eventId);
          await tx.registration.delete({ where: { id } });
          await audit("REGISTRATION_PERMANENTLY_DELETED");
          return { success: true, state: "purged" as const };
        }
        const current = await tx.registration.findFirst({
          where: {
            eventId: record.eventId,
            email: record.email,
            deletedAt: null,
          },
          select: { id: true },
        });
        if (data.action === "keep-current") {
          if (!current || current.id !== data.expectedActiveId)
            throw new AppError(
              "CONFLICT",
              409,
              "The active registration changed. Review the comparison again.",
            );
          await audit("REGISTRATION_RESTORE_CONFLICT_KEPT_ACTIVE", {
            activeRegistrationId: current.id,
          });
          return { success: true, state: "kept-current" as const };
        }
        if (data.action === "replace") {
          if (!current || current.id !== data.expectedActiveId)
            throw new AppError(
              "CONFLICT",
              409,
              "The active registration changed. Review the comparison again.",
            );
          await tx.$queryRaw`SELECT "id" FROM "Registration" WHERE "id"=${current.id} FOR UPDATE`;
          await trashRecord(tx, current.id, actor.userId);
          await tx.auditEvent.create({
            data: {
              actorId: actor.userId,
              targetId: current.id,
              action: "REGISTRATION_DELETED",
              metadata: { eventId: record.eventId, restoredRegistrationId: id },
            },
          });
        } else if (current) {
          throw new AppError(
            "CONFLICT",
            409,
            "An active registration now exists for this email. Review both records before restoring.",
          );
        }
        await tx.registration.update({
          where: { id },
          data: { deletedAt: null, deletedById: null },
        });
        await queueSheetSync(tx, id, record.eventId);
        await audit(
          data.action === "replace"
            ? "REGISTRATION_RESTORED_REPLACING_ACTIVE"
            : "REGISTRATION_RESTORED",
          current ? { replacedRegistrationId: current.id } : undefined,
        );
        return { success: true, state: "active" as const };
      },
      { timeout: 20000, maxWait: 10000 },
    );
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (
      typeof error === "object" &&
      error &&
      "code" in error &&
      error.code === "P2002"
    )
      throw new AppError(
        "CONFLICT",
        409,
        "Another registration was saved. Refresh and compare the records again.",
      );
    throw error;
  }
}

type ComparisonRecord = Prisma.RegistrationGetPayload<{
  select: typeof candidateDetailSelect;
}>;
function comparisonValues(record: ComparisonRecord) {
  return {
    Reference: record.reference,
    "Registered at": record.createdAt.toISOString(),
    "Full name": record.fullName,
    Email: record.email,
    Telephone: record.phone,
    District: record.district.label,
    LinkedIn: record.linkedInUrl,
    Portfolio: record.portfolioUrl,
    Institution: record.institutionName,
    Faculty: record.facultyName,
    Degree: record.degreeName,
    Specialization: record.specialization,
    "Academic status": record.academicYear.label,
    "Graduation year": String(record.graduationYear),
    GPA: record.gpa?.toString(),
    "First preference": record.firstPreference.position.label,
    "Career positions": record.positions
      .map(({ position }) => position.label)
      .sort()
      .join(", "),
    "Other position": record.otherPosition,
    Opportunities: record.opportunities
      .map(({ opportunity }) => opportunity.label)
      .sort()
      .join(", "),
    "Referral source": record.referralSource.label,
    "Other referral": record.referralOther,
    "Email verified at": record.emailVerifiedAt?.toISOString(),
    "Accuracy confirmed": record.consent?.accurate ? "Yes" : "No",
    "Event updates": record.consent?.updates ? "Yes" : "No",
    "Privacy agreement": record.consent?.privacyAgreed ? "Yes" : "No",
    "Privacy version": record.consent?.privacyVersion,
    "Consent recorded at": record.consent?.recordedAt.toISOString(),
  };
}
export async function getRestoreComparison(headers: Headers, id: string) {
  await requireAdmin(headers, "registrations:manage");
  if (!z.uuid().safeParse(id).success)
    throw new AppError("INVALID_REQUEST", 400, "Invalid registration.");
  return getDatabase().$transaction(
    async (tx) => {
      const record = await tx.registration.findUnique({
        where: { id },
        select: candidateDetailSelect,
      });
      if (!record?.deletedAt)
        throw new AppError(
          "CONFLICT",
          409,
          "This registration is no longer in the bin. Refresh the page.",
        );
      const active = await tx.registration.findFirst({
        where: {
          eventId: record.event.id,
          email: record.email,
          deletedAt: null,
        },
        select: candidateDetailSelect,
      });
      if (!active) return { conflict: null };
      const oldValues = comparisonValues(record),
        newValues = comparisonValues(active);
      return {
        conflict: {
          activeId: active.id,
          activeReference: active.reference,
          rows: Object.entries(oldValues).map(([label, value]) => {
            const deleted = value ?? "Not provided",
              current =
                newValues[label as keyof typeof newValues] ?? "Not provided";
            return { label, deleted, current, different: deleted !== current };
          }),
        },
      };
    },
    { isolationLevel: "RepeatableRead", timeout: 15000, maxWait: 10000 },
  );
}
