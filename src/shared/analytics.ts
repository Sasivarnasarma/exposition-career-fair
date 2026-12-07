import type { BeforeSendEvent } from "@vercel/analytics";

const publicPages = new Set([
  "/",
  "/privacy",
  "/register",
  "/registration/success",
  "/verify-email",
]);

export function publicPageView(event: BeforeSendEvent): BeforeSendEvent | null {
  if (event.type !== "pageview") return null;
  try {
    const url = new URL(event.url);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      !publicPages.has(url.pathname)
    )
      return null;
    // Never send query values, fragments, candidate IDs or custom event payloads.
    return { type: "pageview", url: `${url.origin}${url.pathname}` };
  } catch {
    return null;
  }
}
