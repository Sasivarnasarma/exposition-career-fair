import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { createHmac, randomUUID } from "node:crypto";
import { sheetsSettings } from "../src/server/sheets/config";
import {
  signSheetMessage,
  sendToSheet,
  SheetSyncError,
  type SheetMessage,
} from "../src/server/sheets/transport";
import { sheetColumns } from "../src/shared/sheets";
import { sheetActionSchema, sheetListSchema } from "../src/server/sheets/admin";
import { canAdmin } from "../src/shared/admin-policy";
import { runSheetsWorker } from "../src/server/sheets/worker";
import { dispatchSheetsAfterResponse } from "../src/server/sheets/after-response";

const secret = "example-signing-secret-at-least-32-characters";
const settings = {
  url: "https://script.google.com/macros/s/example-deployment/exec",
  secret,
};
const id = randomUUID();
function message(
  revision = 1,
  operation: "upsert" | "delete" = "upsert",
): SheetMessage {
  const cells = sheetColumns.map(() => "");
  cells[0] = id;
  cells[4] = "Example Candidate";
  return {
    id,
    revision,
    operation,
    cells: operation === "delete" ? [] : cells,
  };
}

test("sheet configuration is opt-in, excludes previews and restricts the destination", () => {
  assert.equal(sheetsSettings({}), null);
  assert.equal(
    sheetsSettings({
      GOOGLE_SHEETS_SYNC_ENABLED: "true",
      VERCEL_ENV: "preview",
    }),
    null,
  );
  const source = {
    GOOGLE_SHEETS_SYNC_ENABLED: "true",
    GOOGLE_SHEETS_WEBHOOK_URL: settings.url,
    GOOGLE_SHEETS_SYNC_SECRET: secret,
  };
  assert.deepEqual(sheetsSettings(source), settings);
  for (const url of [
    "http://script.google.com/macros/s/x/exec",
    "https://example.org/macros/s/x/exec",
    settings.url + "?secret=x",
    settings.url + "#fragment",
    "https://script.google.com/macros/s/x/dev",
  ])
    assert.throws(() =>
      sheetsSettings({ ...source, GOOGLE_SHEETS_WEBHOOK_URL: url }),
    );
  assert.throws(() =>
    sheetsSettings({ ...source, GOOGLE_SHEETS_SYNC_SECRET: "short" }),
  );
});
test("sheet management permissions and action bounds reject privilege escalation", () => {
  assert.equal(canAdmin({ role: "ADMIN", active: true }, "sheets:retry"), true);
  assert.equal(
    canAdmin({ role: "ADMIN", active: true }, "sheets:backfill"),
    false,
  );
  assert.equal(
    canAdmin({ role: "SUPER_ADMIN", active: true }, "sheets:backfill"),
    true,
  );
  assert.equal(
    canAdmin({ role: "SUPER_ADMIN", active: false }, "sheets:read"),
    false,
  );
  assert.equal(
    sheetActionSchema.safeParse({ action: "retry", id, secret }).success,
    false,
  );
  assert.equal(
    sheetActionSchema.safeParse({ action: "sync-now", id }).success,
    true,
  );
  assert.equal(
    sheetActionSchema.safeParse({ action: "sync-now", id, secret }).success,
    false,
  );
  assert.equal(
    sheetActionSchema.safeParse({
      action: "backfill",
      eventId: "event",
      cursor: "invalid",
    }).success,
    false,
  );
  assert.equal(sheetListSchema.safeParse({ page: 0 }).success, false);
  assert.equal(
    sheetListSchema.safeParse({ eventId: ["event", "other"] }).success,
    false,
  );
});
test("sheet workers reject unbounded batches and empty or malformed scoped IDs", async () => {
  for (const options of [
    { maxJobs: 0 },
    { maxJobs: 4 },
    { maxJobs: Infinity },
    { jobIds: [] },
    { jobIds: ["invalid"] },
  ])
    await assert.rejects(
      runSheetsWorker(options),
      (error: unknown) =>
        error instanceof SheetSyncError && error.code === "INVALID_OPTIONS",
    );
});
test("unavailable post-response scheduling does not invalidate committed registration changes", () => {
  assert.doesNotThrow(() => dispatchSheetsAfterResponse({ ids: [id] }));
});

// Emulates the small Apps Script service surface, executing the actual shipped receiver.
function receiver() {
  class Sheet {
    rows: unknown[][] = [];
    capacity = 2;
    getMaxRows() {
      return this.capacity;
    }
    insertRowsAfter(_after: number, count: number) {
      this.capacity += count;
      return this;
    }
    getLastRow() {
      return this.rows.length;
    }
    getMaxColumns() {
      return 26;
    }
    insertColumnsAfter() {
      return this;
    }
    setFrozenRows() {
      return this;
    }
    hideSheet() {
      return this;
    }
    deleteRow(row: number) {
      this.rows.splice(row - 1, 1);
    }
    getRange(row: number, col: number, height = 1, width = 1) {
      if (row + height - 1 > this.capacity)
        throw new Error("Grid capacity exceeded");
      const sheetRows = this.rows;
      const range = {
        getValues() {
          return Array.from({ length: height }, (_, r) =>
            Array.from(
              { length: width },
              (_, c) => sheetRows[row + r - 1]?.[col + c - 1] ?? "",
            ),
          );
        },
        getValue() {
          return sheetRows[row - 1]?.[col - 1] ?? "";
        },
        setValues(values: unknown[][]) {
          values.forEach((values, r) =>
            values.forEach((value, c) => {
              sheetRows[row + r - 1] ??= [];
              sheetRows[row + r - 1][col + c - 1] = value;
            }),
          );
          return range;
        },
        setFontWeight() {
          return range;
        },
        setNumberFormat() {
          return range;
        },
        createTextFinder(id: string) {
          const finder = {
            matchEntireCell() {
              return finder;
            },
            useRegularExpression() {
              return finder;
            },
            findAll() {
              return sheetRows
                .map((values, index) => ({ values, index }))
                .filter(
                  ({ values, index }) =>
                    index >= row - 1 &&
                    index < row - 1 + height &&
                    values[col - 1] === id,
                )
                .map(({ index }) => ({ getRow: () => index + 1 }));
            },
          };
          return finder;
        },
      };
      return range;
    }
  }
  const sheets = new Map<string, Sheet>();
  let locked = false,
    flushFailure = false;
  const context = createContext({
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (key: string) =>
          ({
            SYNC_SECRET: secret,
            SPREADSHEET_ID: "example-sheet",
            SHEET_NAME: "Registrations",
          })[key],
      }),
    },
    Utilities: {
      Charset: { UTF_8: "utf8" },
      computeHmacSha256Signature: (value: string, key: string) => [
        ...createHmac("sha256", key).update(value).digest(),
      ],
    },
    ContentService: {
      MimeType: { JSON: "json" },
      createTextOutput: (body: string) => ({
        setMimeType: () => JSON.parse(body),
      }),
    },
    LockService: {
      getScriptLock: () => ({
        tryLock: () => {
          if (locked) return false;
          locked = true;
          return true;
        },
        hasLock: () => locked,
        releaseLock: () => {
          locked = false;
        },
      }),
    },
    SpreadsheetApp: {
      openById: () => ({
        getSheetByName: (name: string) => sheets.get(name),
        insertSheet: (name: string) => {
          const sheet = new Sheet();
          sheets.set(name, sheet);
          return sheet;
        },
      }),
      flush: () => {
        if (flushFailure) {
          flushFailure = false;
          throw new Error("private provider details");
        }
      },
    },
  });
  runInContext(
    readFileSync("integrations/google-sheets/Code.gs", "utf8"),
    context,
  );
  const post = (envelope: unknown) =>
    context.doPost({ postData: { contents: JSON.stringify(envelope) } });
  return {
    sheets,
    post,
    context,
    failFlush: () => {
      flushFailure = true;
    },
  };
}
test("Apps Script verifies signatures, freshness, schema and headers before accepting data", () => {
  const app = receiver();
  assert.deepEqual(
    Array.from(app.context.SYNC_HEADERS),
    Array.from(sheetColumns),
  );
  for (const envelope of [
    signSheetMessage(message(), "wrong-secret"),
    signSheetMessage(message(), secret, Date.now() - 600000),
    { ...signSheetMessage(message(), secret), payload: "tampered" },
    signSheetMessage({ ...message(), cells: [id] }, secret),
  ])
    assert.equal(app.post(envelope).ok, false);
  assert.equal(app.sheets.size, 0);
  assert.equal(app.context.doGet().ok, false);
  assert.equal(app.post(signSheetMessage(message(), secret)).ok, true);
  app.sheets.get("Registrations")!.rows[0][0] = "Changed header";
  assert.equal(app.post(signSheetMessage(message(2), secret)).ok, false);
});
test("the receiver expands both managed tabs when registration rows exceed the current grid", () => {
  const app = receiver();
  assert.equal(app.post(signSheetMessage(message(), secret)).ok, true);
  const second = message();
  second.id = randomUUID();
  second.cells[0] = second.id;
  assert.equal(app.post(signSheetMessage(second, secret)).ok, true);
  assert.equal(app.sheets.get("Registrations")!.rows.length, 3);
  assert.equal(app.sheets.get("_SyncState")!.rows.length, 3);
});
test("Apps Script retries, newer revisions, deletes and restores never duplicate or resurrect stale data", () => {
  const app = receiver();
  const send = (value: SheetMessage) =>
    app.post(signSheetMessage(value, secret));
  assert.equal(send(message()).ok, true);
  assert.equal(send(message()).ok, true);
  assert.equal(app.sheets.get("Registrations")!.rows.length, 2);
  assert.equal(send(message(2, "delete")).ok, true);
  assert.equal(app.sheets.get("Registrations")!.rows.length, 1);
  assert.equal(send(message(1)).ok, true);
  assert.equal(app.sheets.get("Registrations")!.rows.length, 1);
  assert.equal(send(message(3)).ok, true);
  assert.equal(app.sheets.get("Registrations")!.rows.length, 2);
  assert.equal(send(message(2, "delete")).ok, true);
  assert.equal(app.sheets.get("Registrations")!.rows.length, 2);
  assert.equal(app.sheets.get("_SyncState")!.rows[1][1], 3);
});
test("Apps Script can recover after a partial write and escapes spreadsheet formulas", () => {
  const app = receiver(),
    value = message();
  value.cells[4] = ' =IMPORTXML("private")';
  value.cells[6] = "+94771234567";
  app.failFlush();
  const first = app.post(signSheetMessage(value, secret));
  assert.equal(first.ok, false);
  assert.equal(JSON.stringify(first).includes("private"), false);
  assert.equal(app.post(signSheetMessage(value, secret)).ok, true);
  const rows = app.sheets.get("Registrations")!.rows;
  assert.equal(rows.length, 2);
  assert.equal(rows[1][4], '\' =IMPORTXML("private")');
  assert.equal(rows[1][6], "'+94771234567");
});
test("an interrupted new revision still prevents an older request from restoring deleted data", () => {
  const app = receiver();
  assert.equal(app.post(signSheetMessage(message(1), secret)).ok, true);
  app.failFlush();
  assert.equal(
    app.post(signSheetMessage(message(3, "delete"), secret)).ok,
    false,
  );
  assert.equal(app.post(signSheetMessage(message(2), secret)).ok, true);
  assert.equal(app.sheets.get("_SyncState")!.rows[1][1], 3);
  assert.equal(
    app.post(signSheetMessage(message(3, "delete"), secret)).ok,
    true,
  );
  assert.equal(app.sheets.get("Registrations")!.rows.length, 1);
  assert.equal(app.sheets.get("_SyncState")!.rows[1][2], true);
});
test("sheet transport accepts only the matching acknowledgement and safe Google response redirect", async () => {
  const original = globalThis.fetch;
  try {
    let calls = 0;
    globalThis.fetch = async (target, options) => {
      calls++;
      if (calls === 1) {
        assert.equal(String(target), settings.url);
        assert.equal(options?.method, "POST");
        return new Response(null, {
          status: 302,
          headers: {
            location:
              "https://script.googleusercontent.com/macros/echo?example=1",
          },
        });
      }
      assert.equal(options?.method, undefined);
      assert.equal(options?.body, undefined);
      return Response.json({ ok: true, id, revision: 1 });
    };
    await sendToSheet(message(), settings);
    assert.equal(calls, 2);
    globalThis.fetch = async () =>
      Response.json({ ok: true, id: randomUUID(), revision: 1 });
    await assert.rejects(
      sendToSheet(message(), settings),
      (error: unknown) =>
        error instanceof SheetSyncError &&
        error.code === "INVALID_ACKNOWLEDGEMENT",
    );
    globalThis.fetch = async () =>
      new Response(null, {
        status: 302,
        headers: { location: "https://example.org/collect" },
      });
    await assert.rejects(
      sendToSheet(message(), settings),
      (error: unknown) =>
        error instanceof SheetSyncError && error.code === "UNEXPECTED_REDIRECT",
    );
    globalThis.fetch = async () => {
      throw new Error("private secret in provider failure");
    };
    await assert.rejects(
      sendToSheet(message(), settings),
      (error: unknown) =>
        error instanceof Error && !error.message.includes("private"),
    );
  } finally {
    globalThis.fetch = original;
  }
});
