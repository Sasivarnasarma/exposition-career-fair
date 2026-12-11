import assert from "node:assert/strict";
import { test } from "node:test";
import {
  sendTelegramRegistration,
  telegramSettings,
} from "../src/server/telegram/send";

const settings = { botToken: "12345:example-token", chatId: "-10012345" };
const environment = {
  TELEGRAM_NOTIFICATIONS_ENABLED: "true",
  TELEGRAM_BOT_TOKEN: settings.botToken,
  TELEGRAM_CHAT_ID: settings.chatId,
};
const candidate = {
  id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
  reference: "EXPO-2027-EXAMPLE",
  fullName: "Example <b>candidate</b>\n& Co",
  institutionName: "Example University",
  degreeName: "Computer Science",
  graduationYear: 2027,
  firstPreference: { position: { label: "Software Engineering" } },
  event: { name: "Industrial Week 2027" },
};
const origin = "https://industrialweek.example";

test("Telegram alerts require opt-in and a numeric group ID, and skip previews", () => {
  assert.equal(telegramSettings({}), null);
  assert.equal(
    telegramSettings({ ...environment, VERCEL_ENV: "preview" }),
    null,
  );
  assert.deepEqual(telegramSettings(environment), settings);
  assert.throws(() =>
    telegramSettings({ ...environment, TELEGRAM_CHAT_ID: "12345" }),
  );
  assert.throws(() =>
    telegramSettings({ ...environment, TELEGRAM_BOT_TOKEN: "invalid/token" }),
  );
});

test("Telegram sends a shareable message with escaped text and an admin record link", async (t) => {
  const send = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ ok: true }),
  );
  await sendTelegramRegistration(settings, candidate, origin);
  assert.equal(send.mock.callCount(), 1);
  const [endpoint, request] = send.mock.calls[0].arguments as [
    string,
    RequestInit,
  ];
  const body = JSON.parse(String(request.body));
  const url = `${origin}/admin/registrations/${candidate.id}`;
  assert.equal(
    endpoint,
    `https://api.telegram.org/bot${settings.botToken}/sendMessage`,
  );
  assert.equal(request.method, "POST");
  assert.equal(request.redirect, "error");
  assert.equal(body.chat_id, settings.chatId);
  assert.equal(Object.hasOwn(body, "protect_content"), false);
  assert.equal(body.link_preview_options.is_disabled, true);
  assert.ok(
    body.text.includes("Example &lt;b&gt;candidate&lt;/b&gt; &amp; Co"),
  );
  assert.ok(body.text.includes(`<a href="${url}">${url}</a>`));
});

test("Telegram reports API rejection without repeating the send", async (t) => {
  const send = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ ok: false }, { status: 429 }),
  );
  await assert.rejects(
    sendTelegramRegistration(settings, candidate, origin),
    /Telegram did not accept/,
  );
  assert.equal(send.mock.callCount(), 1);
});
