import "server-only";
export function sheetsSettings(
  source: Record<string, string | undefined> = process.env,
) {
  if (source.GOOGLE_SHEETS_SYNC_ENABLED !== "true") return null;
  // Preview deployments must never send candidate information to the live sheet.
  if (source.VERCEL_ENV && source.VERCEL_ENV !== "production") return null;
  const url = new URL(source.GOOGLE_SHEETS_WEBHOOK_URL || "invalid:");
  const secret = source.GOOGLE_SHEETS_SYNC_SECRET || "";
  if (
    url.protocol !== "https:" ||
    url.hostname !== "script.google.com" ||
    url.port ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !/^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url.pathname) ||
    secret.length < 32 ||
    secret.length > 256
  )
    throw new Error("Google Sheets sync is not configured correctly");
  return { url: url.href, secret };
}
