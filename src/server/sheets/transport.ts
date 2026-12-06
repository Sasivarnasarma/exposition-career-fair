import "server-only";
import { createHmac } from "node:crypto";
import { sheetColumns } from "../../shared/sheets";
export type SheetMessage = {
  id: string;
  revision: number;
  operation: "upsert" | "delete";
  cells: string[];
};
export class SheetSyncError extends Error {
  constructor(public code: string) {
    super(code);
  }
}
export function signSheetMessage(
  message: SheetMessage,
  secret: string,
  timestamp = Date.now(),
) {
  const payload = JSON.stringify({ schema: 1, ...message });
  const signature = createHmac("sha256", secret)
    .update(`${timestamp}.${payload}`)
    .digest("hex");
  return { timestamp, payload, signature };
}
export type SheetTransport = (
  message: SheetMessage,
  settings: { url: string; secret: string },
) => Promise<void>;
export const sendToSheet: SheetTransport = async (message, settings) => {
  if (
    message.operation === "upsert" &&
    message.cells.length !== sheetColumns.length
  )
    throw new SheetSyncError("INVALID_PAYLOAD");
  try {
    // Apps Script redirects ContentService responses to googleusercontent.com.
    // Follow only that HTTPS response location; never repost the signed payload.
    const signal = AbortSignal.timeout(12000);
    let response = await fetch(settings.url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(signSheetMessage(message, settings.secret)),
      redirect: "manual",
      signal,
    });
    if ([301, 302, 303].includes(response.status)) {
      const redirect = new URL(response.headers.get("location") || "invalid:");
      if (
        redirect.protocol !== "https:" ||
        redirect.hostname !== "script.googleusercontent.com" ||
        redirect.username ||
        redirect.password ||
        redirect.port
      )
        throw new SheetSyncError("UNEXPECTED_REDIRECT");
      response = await fetch(redirect.href, { redirect: "error", signal });
    }
    if (!response.ok) throw new SheetSyncError("GOOGLE_UNAVAILABLE");
    const text = await response.text();
    if (text.length > 4096) throw new SheetSyncError("INVALID_ACKNOWLEDGEMENT");
    const ack = JSON.parse(text);
    if (
      ack?.ok !== true ||
      ack.id !== message.id ||
      ack.revision !== message.revision
    )
      throw new SheetSyncError("INVALID_ACKNOWLEDGEMENT");
  } catch (error) {
    if (error instanceof SheetSyncError) throw error;
    throw new SheetSyncError("GOOGLE_UNAVAILABLE");
  }
};
