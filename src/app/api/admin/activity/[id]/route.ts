import { getAuditLogDetail } from "@/server/admin/audit-log";
import { errorResponse } from "@/server/http/errors";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    return Response.json(
      await getAuditLogDetail(request.headers, (await context.params).id),
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
