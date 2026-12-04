import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import robots from "../src/app/robots";
import sitemap from "../src/app/sitemap";
import manifest from "../src/app/manifest";
import { site } from "../src/config/site";
import {
  canonicalOrigin,
  publicPageMetadata,
  searchIndexingEnabled,
  socialImage,
  websiteStructuredData,
} from "../src/config/seo";

const original = { ...process.env };
afterEach(() => {
  for (const key of Object.keys(process.env))
    if (!(key in original)) delete process.env[key];
  Object.assign(process.env, original);
});

test("only production permits search indexing", () => {
  assert.equal(
    searchIndexingEnabled({ NODE_ENV: "production", VERCEL_ENV: "production" }),
    true,
  );
  assert.equal(searchIndexingEnabled({ NODE_ENV: "production" }), true);
  for (const source of [
    { NODE_ENV: "development" },
    { NODE_ENV: "test" },
    { NODE_ENV: "production", VERCEL_ENV: "preview" },
    { NODE_ENV: "production", VERCEL_ENV: "development" },
  ])
    assert.equal(searchIndexingEnabled(source), false);
});

test("sitemap exposes public content and previews are excluded", () => {
  Object.assign(process.env, {
    NODE_ENV: "production",
    VERCEL_ENV: "production",
  });
  assert.deepEqual(
    sitemap().map((entry) => entry.url),
    [canonicalOrigin + "/", canonicalOrigin + "/privacy"],
  );
  assert.equal(robots().sitemap, canonicalOrigin + "/sitemap.xml");
  Object.assign(process.env, { VERCEL_ENV: "preview" });
  assert.deepEqual(sitemap(), []);
  assert.deepEqual(robots().rules, { userAgent: "*", disallow: "/" });
});

test("public metadata has route-specific canonical and share destinations", () => {
  assert.equal(site.name, "Industrial Week");
  assert.equal(manifest().name, "Industrial Week 2027");
  const metadata = publicPageMetadata(
    "/privacy",
    "Privacy notice",
    "How candidate data is handled",
  );
  assert.equal(metadata.alternates?.canonical, "/privacy");
  assert.ok(metadata.openGraph && "url" in metadata.openGraph);
  assert.equal(metadata.openGraph.url, "/privacy");
  assert.ok(metadata.twitter && "card" in metadata.twitter);
  assert.equal(metadata.twitter.card, "summary_large_image");
  assert.equal(websiteStructuredData["@type"], "WebSite");
  assert.ok(!("startDate" in websiteStructuredData));
  assert.equal(socialImage.width, 1200);
  assert.equal(socialImage.height, 630);
});

test("brand icons and social artwork have the correct dimensions and formats", async () => {
  const require = createRequire(import.meta.url);
  const sharp = createRequire(require.resolve("next/package.json"))("sharp");
  for (const [path, width, height] of [
    ["src/app/icon.png", 512, 512],
    ["src/app/apple-icon.png", 180, 180],
    ["public/images/brand/icon-192.png", 192, 192],
    ["public/images/brand/industrial-week-social.png", 1200, 630],
  ] as const) {
    const data = await sharp(path).metadata();
    assert.equal(data.width, width);
    assert.equal(data.height, height);
    assert.equal(data.format, "png");
  }
  const ico = readFileSync("src/app/favicon.ico");
  assert.equal(ico.readUInt16LE(2), 1);
  assert.equal(ico.readUInt16LE(4), 3);
  const icons = manifest().icons!;
  assert.equal(icons.length, 2);
  assert.equal(manifest().display, "browser");
});
