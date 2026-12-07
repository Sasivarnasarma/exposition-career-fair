import assert from "node:assert/strict";
import { test } from "node:test";
import { drainSheetsQueue } from "../src/server/sheets/drain";

const batch = (processed: number, synced = processed, failed = 0) => ({
  disabled: false,
  processed,
  synced,
  failed,
});

test("cron drains more than three jobs and stops when no eligible work remains", async () => {
  let calls = 0;
  const result = await drainSheetsQueue(async () =>
    batch(++calls <= 12 ? 1 : 0),
  );
  assert.equal(calls, 13);
  assert.deepEqual(result, {
    ...batch(12),
    stopReason: "no-eligible-jobs",
  });
});

test("cron stops claiming before its time budget and finishes its last job", async () => {
  let elapsed = 0;
  let calls = 0;
  const result = await drainSheetsQueue(
    async () => {
      calls++;
      elapsed += 80_000;
      return batch(1);
    },
    () => elapsed,
  );
  assert.equal(calls, 3);
  assert.deepEqual(result, { ...batch(3), stopReason: "time-limit" });
});

test("a failed delivery does not prevent remaining eligible jobs from syncing", async () => {
  const responses = [batch(1, 0, 1), batch(1), batch(0)];
  const result = await drainSheetsQueue(async () => responses.shift()!);
  assert.deepEqual(result, {
    ...batch(2, 1, 1),
    stopReason: "no-eligible-jobs",
  });
});

test("disabled delivery stops immediately without repeatedly polling", async () => {
  let calls = 0;
  const result = await drainSheetsQueue(async () => {
    calls++;
    return { ...batch(0), disabled: true };
  });
  assert.equal(calls, 1);
  assert.equal(result.disabled, true);
  assert.equal(result.stopReason, "disabled");
});
