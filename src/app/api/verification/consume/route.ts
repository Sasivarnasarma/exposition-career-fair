import { handleVerification } from "@/server/email/verification-handler";
import { dispatchSheetsAfterResponse } from "@/server/sheets/after-response";
export const maxDuration = 60;
export async function POST(request: Request) {
  const response = await handleVerification(request, "consume");
  if (response.ok) dispatchSheetsAfterResponse();
  return response;
}
