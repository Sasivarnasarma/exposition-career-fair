import Link from "next/link";
import { publicPageMetadata } from "@/config/seo";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { PrivacyNoticeContent } from "@/components/privacy/notice-content";
export const metadata: Metadata = publicPageMetadata(
  "/privacy",
  "Privacy Notice | Exposition Industrial Week",
  "Learn how Exposition Industrial Week collects, uses and protects registration information, including consent, retention and your choices.",
);
export default function PrivacyPage() {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="site-container flex-1 py-12 sm:py-20"
    >
      <Card className="mx-auto max-w-3xl">
        <Link
          href="/"
          className="mb-6 inline-flex min-h-11 items-center gap-2 rounded-lg text-sm text-muted-foreground hover:text-primary"
        >
          <ArrowLeft aria-hidden className="size-4" />
          Back to Industrial Week
        </Link>
        <p className="eyebrow">Your information</p>
        <h1 className="mt-4 font-display text-4xl leading-tight sm:text-5xl">
          Privacy notice
        </h1>
        <PrivacyNoticeContent />
      </Card>
    </main>
  );
}
