import { timingSafeEqual } from "node:crypto";
import { runEmailWorker } from "@/server/email/worker";
import { errorResponse } from "@/server/http/errors";
import { drainSheetsQueue } from "@/server/sheets/drain";
export const maxDuration = 300;
export async function GET(request: Request) {
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production")
    return Response.json(
      { disabled: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  const secret = process.env.CRON_SECRET;
  const supplied = request.headers.get("authorization") || "";
  const expected = `Bearer ${secret || ""}`;
  if (
    !secret ||
    secret.length < 32 ||
    Buffer.byteLength(supplied) !== Buffer.byteLength(expected) ||
    !timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))
  )
    return Response.json(
      { error: { message: "Not allowed" } },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  try {
    // Independent queues share the Hobby daily recovery trigger and bounded runtime.
    const [email, sheets] = await Promise.allSettled([
      runEmailWorker({ maxJobs: 3 }),
      drainSheetsQueue(),
    ]);
    return Response.json(
      {
        email: email.status === "fulfilled" ? email.value : { failed: true },
        sheets: sheets.status === "fulfilled" ? sheets.value : { failed: true },
      },
      {
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
export const POST = GET;
