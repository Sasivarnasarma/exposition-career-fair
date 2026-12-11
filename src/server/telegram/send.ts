import "server-only";

export function telegramSettings(
  env: Record<string, string | undefined> = process.env,
) {
  if (
    env.TELEGRAM_NOTIFICATIONS_ENABLED !== "true" ||
    (env.VERCEL_ENV && env.VERCEL_ENV !== "production")
  )
    return null;

  const botToken = env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = env.TELEGRAM_CHAT_ID?.trim();
  if (
    !botToken ||
    !/^\d+:[\w-]+$/.test(botToken) ||
    !chatId ||
    !/^-[1-9]\d*$/.test(chatId)
  )
    throw new Error("Telegram bot token or group chat ID is invalid");

  return { botToken, chatId };
}

type RegistrationSummary = {
  id: string;
  reference: string;
  fullName: string;
  institutionName: string;
  degreeName: string;
  graduationYear: number;
  firstPreference: { position: { label: string } };
  event: { name: string };
};

const htmlEntities: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
};

function messageField(value: string) {
  return value
    .replace(/[\p{Cc}\p{Bidi_Control}]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim()
    .replace(/[&<>]/g, (character) => htmlEntities[character]);
}

export async function sendTelegramRegistration(
  settings: NonNullable<ReturnType<typeof telegramSettings>>,
  registration: RegistrationSummary,
  origin: string,
) {
  const adminUrl = new URL(
    `/admin/registrations/${encodeURIComponent(registration.id)}`,
    origin,
  );
  const url = messageField(adminUrl.href);
  const adminLink =
    adminUrl.protocol === "https:" ? `<a href="${url}">${url}</a>` : url;
  const response = await fetch(
    `https://api.telegram.org/bot${settings.botToken}/sendMessage`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: settings.chatId,
        parse_mode: "HTML",
        protect_content: true,
        link_preview_options: { is_disabled: true },
        text: [
          "📥 <b>New pre-registration</b>",
          messageField(registration.event.name),
          "",
          `<b>Name:</b> ${messageField(registration.fullName)}`,
          `<b>Institution:</b> ${messageField(registration.institutionName)}`,
          `<b>Degree:</b> ${messageField(registration.degreeName)}`,
          `<b>Graduation year:</b> ${registration.graduationYear}`,
          `<b>First preference:</b> ${messageField(registration.firstPreference.position.label)}`,
          `<b>Reference:</b> ${messageField(registration.reference)}`,
          "",
          `<b>Open registration:</b> ${adminLink}`,
        ].join("\n"),
      }),
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    },
  );
  const result = (await response.json()) as { ok?: boolean } | null;
  if (!response.ok || result?.ok !== true)
    throw new Error("Telegram did not accept the registration notification");
}
