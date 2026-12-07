"use client";

import { Analytics } from "@vercel/analytics/next";
import { publicPageView } from "@/shared/analytics";

export function WebAnalytics() {
  return <Analytics beforeSend={publicPageView} debug={false} />;
}
