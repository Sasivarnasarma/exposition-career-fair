import { authSettings } from "@/server/config/auth";
import { requireAdmin } from "@/server/auth/permissions";
import { changeSheetSync } from "@/server/sheets/admin";
import { dispatchSheetsAfterResponse } from "@/server/sheets/after-response";
import { assertTrustedOrigin, readBoundedJson } from "@/server/http/request";
import { AppError, errorResponse } from "@/server/http/errors";
import { consumeRateLimit, rateLimitKey } from "@/server/security/rate-limit";
import { deliverSheetNow } from "@/server/sheets/immediate";
export const maxDuration = 60;
export async function POST(request: Request) {
  try {
    assertTrustedOrigin(request, authSettings().origin);
    const actor = await requireAdmin(request.headers, "sheets:retry");
    if (
      !(
        await consumeRateLimit(
          rateLimitKey("sheets-management", actor.userId),
          60,
          900,
        )
      ).allowed
    )
      throw new AppError(
        "RATE_LIMITED",
        429,
        "Too many sync requests. Please try again later.",
      );
    const result = await changeSheetSync(
      request.headers,
      await readBoundedJson(request, 2048),
    );
    const delivery =
      "syncId" in result && result.syncId && result.revision
        ? await deliverSheetNow(result.syncId, result.revision!)
        : null;
    if (!delivery) dispatchSheetsAfterResponse();
    return Response.json(
      { ...result, ...delivery },
      {
        headers: { "Cache-Control": "private, no-store" },
      },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
