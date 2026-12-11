import "server-only";
import { after } from "next/server";
import { getDatabase } from "../db";
import { registrationSettings } from "../registrations/config";
import { sendTelegramRegistration, telegramSettings } from "./send";

export function dispatchTelegramAfterResponse(reference: string) {
  try {
    const settings = telegramSettings();
    if (!settings) return;

    after(async () => {
      try {
        const registration = await getDatabase().registration.findUnique({
          where: { reference, deletedAt: null },
          select: {
            id: true,
            reference: true,
            fullName: true,
            institutionName: true,
            degreeName: true,
            graduationYear: true,
            firstPreference: {
              select: { position: { select: { label: true } } },
            },
            event: { select: { name: true } },
          },
        });
        if (registration)
          await sendTelegramRegistration(
            settings,
            registration,
            registrationSettings().origin,
          );
      } catch {
        console.warn("Telegram registration notification failed");
      }
    });
  } catch {
    console.warn("Telegram registration notification could not be scheduled");
  }
}
