export type AdminPermission =
  | "dashboard:read"
  | "registrations:read"
  | "registrations:export"
  | "registrations:manage"
  | "registrations:purge"
  | "audit:read"
  | "sheets:read"
  | "sheets:retry"
  | "sheets:backfill"
  | "admins:manage";
export function canAdmin(
  profile: { active: boolean; role: string } | null | undefined,
  permission: AdminPermission,
) {
  if (!profile?.active) return false;
  const common: readonly AdminPermission[] = [
    "dashboard:read",
    "registrations:read",
    "registrations:export",
    "registrations:manage",
    "sheets:read",
    "sheets:retry",
  ];
  if (profile.role === "SUPER_ADMIN")
    return [
      ...common,
      "admins:manage",
      "registrations:purge",
      "audit:read",
      "sheets:backfill",
    ].includes(permission);
  return profile.role === "ADMIN" && common.includes(permission);
}
