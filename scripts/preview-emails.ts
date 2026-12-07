import "./load-env";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { renderEmail, type EmailKind } from "../src/server/email/templates";
import { canonicalOrigin } from "../src/config/seo";

function previewEmails() {
  const directory = "email-previews";
  mkdirSync(directory, { recursive: true });
  const examples: { kind: EmailKind; actionUrl: string; name: string }[] = [
    {
      kind: "REGISTRATION_CONFIRMATION",
      actionUrl:
        "https://industrialweek.example.org/verify-email#token=placeholder",
      name: "registration-confirmation",
    },
    {
      kind: "CANDIDATE_VERIFICATION",
      actionUrl:
        "https://industrialweek.example.org/verify-email#token=placeholder",
      name: "candidate-verification",
    },
    {
      kind: "ADMIN_INVITATION",
      actionUrl:
        "https://industrialweek.example.org/admin/accept-invitation#token=placeholder",
      name: "admin-invitation",
    },
    {
      kind: "ADMIN_PASSWORD_RESET",
      actionUrl:
        "https://industrialweek.example.org/admin/reset-password#token=placeholder",
      name: "admin-password-reset",
    },
  ];
  for (const example of examples) {
    const message = renderEmail({
      kind: example.kind,
      recipientName: "Example Recipient",
      actionUrl: example.actionUrl,
      reference: "EXPO-2027-EXAMPLE-REFERENCE",
      mainWebsite: "https://exposition.lk",
      logoUrl:
        process.env.EMAIL_LOGO_URL?.trim() ||
        new URL("/images/brand/exposition-issue-22-email.png", canonicalOrigin)
          .href,
      whatsappUrl: "https://chat.whatsapp.com/example",
    });
    writeFileSync(join(directory, `${example.name}.html`), message.html);
    writeFileSync(
      join(directory, `${example.name}.txt`),
      `${message.subject}\n\n${message.text}\n`,
    );
    console.log(`Created ${example.name} preview`);
  }
}
try {
  previewEmails();
} catch {
  console.error("Email preview generation failed.");
  process.exitCode = 1;
}
