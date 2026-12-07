import assert from "node:assert/strict";
import { test } from "node:test";
import { publicPageView } from "../src/shared/analytics";

test("public page analytics remove query values and verification fragments", () => {
  for (const path of [
    "/",
    "/privacy",
    "/register",
    "/registration/success",
    "/verify-email",
  ]) {
    assert.deepEqual(
      publicPageView({
        type: "pageview",
        url: `https://example.org${path}?email=private%40example.org#private-token`,
      }),
      { type: "pageview", url: `https://example.org${path}` },
    );
  }
});

test("analytics exclude private routes, unknown paths and custom events", () => {
  for (const path of [
    "/admin",
    "/admin/login",
    "/admin/registrations/private-id",
    "/api/registrations",
    "/unknown/private-value",
  ]) {
    assert.equal(
      publicPageView({ type: "pageview", url: `https://example.org${path}` }),
      null,
    );
  }
  assert.equal(
    publicPageView({ type: "event", url: "https://example.org/" }),
    null,
  );
});

test("analytics reject malformed URLs, credentials and non-HTTPS URLs", () => {
  for (const url of [
    "invalid",
    "http://example.org/",
    "https://private:secret@example.org/",
    "javascript:alert(1)",
  ]) {
    assert.equal(publicPageView({ type: "pageview", url }), null);
  }
});
