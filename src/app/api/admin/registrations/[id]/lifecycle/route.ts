import { authSettings } from "@/server/config/auth";
import { requireAdmin } from "@/server/auth/permissions";
import {
  changeRegistrationState,
  getRestoreComparison,
} from "@/server/admin/registration-lifecycle";
import { AppError, errorResponse } from "@/server/http/errors";
import { assertTrustedOrigin, readBoundedJson } from "@/server/http/request";
import { consumeRateLimit, rateLimitKey } from "@/server/security/rate-limit";
import { dispatchSheetsAfterResponse } from "@/server/sheets/after-response";
export const maxDuration = 60;

type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) {
  try {
    return Response.json(
      await getRestoreComparison(request.headers, (await context.params).id),
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
export async function POST(request: Request, context: Context) {
  try {
    assertTrustedOrigin(request, authSettings().origin);
    const actor = await requireAdmin(request.headers, "registrations:manage");
    const limit = await consumeRateLimit(
      rateLimitKey("registration-management", actor.userId),
      60,
      900,
    );
    if (!limit.allowed)
      throw new AppError(
        "RATE_LIMITED",
        429,
        "Too many registration changes. Please try again later.",
      );
    const id = (await context.params).id;
    const input = await readBoundedJson(request, 2048);
    const result = await changeRegistrationState(request.headers, id, input);
    const replacedId =
      typeof input === "object" &&
      input &&
      "expectedActiveId" in input &&
      typeof input.expectedActiveId === "string"
        ? input.expectedActiveId
        : null;
    dispatchSheetsAfterResponse({ ids: replacedId ? [id, replacedId] : [id] });
    return Response.json(result, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
