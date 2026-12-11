export const adminReturnHeader = "x-admin-return-path";

const protectedAdminPath =
  /^\/admin(?:\/(?:activity|admins|sheets|registrations(?:\/[a-f\d-]{36})?))?\/?$/i;

export function adminReturnPath(value: string | null) {
  if (!value || value.length > 2048 || /[\s\\#]/.test(value)) return null;
  const [pathname] = value.split("?", 1);
  return protectedAdminPath.test(pathname) ? value : null;
}

export function adminSessionLogin(returnPath: string | null) {
  const params = new URLSearchParams({ reason: "session" });
  const safePath = adminReturnPath(returnPath);
  if (safePath) params.set("next", safePath);
  return `/admin/login?${params}`;
}
