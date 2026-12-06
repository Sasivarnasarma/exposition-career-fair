import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { headers } from "next/headers";
import { connection } from "next/server";
import { getSheetSyncStatus, sheetListSchema } from "@/server/sheets/admin";
import { sheetStates, sheetStateLabel } from "@/shared/sheets";
import { SheetsControls } from "@/components/admin/sheets-controls";
import { WorkspaceLoading } from "@/components/admin/workspace-loading";
import { Button, buttonVariants } from "@/components/ui/button";
export const metadata: Metadata = { title: "Google Sheets sync" };
export const instant = false;
type Params = Record<string, string | string[] | undefined>;
async function SheetStatus({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  await connection();
  const raw = await searchParams;
  const parsed = sheetListSchema.safeParse(
    Object.fromEntries(
      Object.entries(raw).filter(
        ([, value]) => value !== undefined && value !== "",
      ),
    ),
  );
  if (!parsed.success)
    return (
      <section className="space-y-5">
        <h1 className="text-2xl font-semibold">Check your sync filters</h1>
        <Link
          href="/admin/sheets"
          className={buttonVariants({ variant: "outline" })}
        >
          Clear filters
        </Link>
      </section>
    );
  const filters = parsed.data;
  const data = await getSheetSyncStatus(await headers(), filters);
  const pageHref = (page: number) => {
    const query = new URLSearchParams({ page: String(page) });
    if (filters.state) query.set("state", filters.state);
    if (filters.eventId) query.set("eventId", filters.eventId);
    return `/admin/sheets?${query}`;
  };
  return (
    <section className="space-y-7">
      <div>
        <Link
          href="/admin/registrations"
          className="inline-flex min-h-11 items-center text-sm text-primary"
        >
          Back to candidates
        </Link>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">
          Google Sheets sync
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-7 text-muted-foreground">
          The app sends registration details to the organiser’s private sheet.
          Changes made in Google Sheets do not update the app. Status shows the
          latest queued revision.
        </p>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground">
          New registrations attempt delivery immediately. Imported records wait
          in the queue; automatic recovery runs daily on the deployed site. Use
          Sync now on a record to send it immediately and wait for confirmation.
        </p>
      </div>
      {data.configuration !== "ready" && (
        <p
          role="status"
          className="rounded-2xl border border-primary/25 bg-primary/5 p-5 text-sm leading-7"
        >
          {data.configuration === "invalid"
            ? "Sync configuration needs attention. Ask the super administrator to check the deployment settings."
            : "Automatic delivery is disabled. New changes stay queued until the Apps Script deployment is configured and sync is enabled."}
        </p>
      )}
      <form
        key={`${filters.eventId}:${filters.state}`}
        action="/admin/sheets"
        method="get"
        className="grid gap-5 rounded-2xl border border-border bg-card p-5 sm:grid-cols-3"
      >
        <label className="grid gap-3 text-xs text-muted-foreground">
          Event
          <select
            name="eventId"
            defaultValue={filters.eventId || ""}
            className="min-h-11 min-w-0 rounded-xl border border-input bg-background px-3 text-base text-foreground sm:text-sm"
          >
            <option value="">All events</option>
            {data.events.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-3 text-xs text-muted-foreground">
          Status
          <select
            name="state"
            defaultValue={filters.state || ""}
            className="min-h-11 min-w-0 rounded-xl border border-input bg-background px-3 text-base text-foreground sm:text-sm"
          >
            <option value="">All statuses</option>
            {sheetStates.map((s) => (
              <option key={s} value={s}>
                {sheetStateLabel(s)}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-end">
          <Button type="submit">Apply filters</Button>
        </div>
      </form>
      {data.superAdmin && (
        <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
          <h2 className="font-semibold">Import existing registrations</h2>
          <p className="text-sm leading-7 text-muted-foreground">
            Select one event above, then queue its existing registrations. No
            duplicate rows are created. Failed deliveries are retried
            automatically until they need manual attention.
          </p>
          <SheetsControls
            eventId={filters.eventId}
            disabled={!filters.eventId || data.configuration !== "ready"}
          />
        </div>
      )}
      <p className="text-sm text-muted-foreground">
        {data.total.toLocaleString("en")} sync records · Page {data.page} of{" "}
        {data.totalPages}
      </p>
      <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
        {data.rows.map((row) => (
          <li
            key={row.id}
            className="flex flex-wrap items-start justify-between gap-5 p-5"
          >
            <div className="min-w-0 space-y-2">
              {row.fullName && (
                <p className="text-sm font-semibold break-words">
                  {row.fullName}
                </p>
              )}
              {row.email && (
                <p className="text-sm break-all text-muted-foreground">
                  {row.email}
                </p>
              )}
              <p className="text-sm font-medium break-all">
                {row.exists ? (
                  <Link
                    href={`/admin/registrations/${row.id}`}
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    {row.reference}
                  </Link>
                ) : (
                  row.reference
                )}
              </p>
              <p className="text-sm">
                {sheetStateLabel(row.state)} · Revision {row.revision} ·{" "}
                {row.attempts} {row.attempts === 1 ? "attempt" : "attempts"}
              </p>
              <p className="text-xs leading-6 text-muted-foreground">
                Last successful sync:{" "}
                {row.syncedAt
                  ? new Intl.DateTimeFormat("en-GB", {
                      dateStyle: "medium",
                      timeStyle: "short",
                      timeZone: "Asia/Colombo",
                    }).format(new Date(row.syncedAt))
                  : "Not yet synced"}
              </p>
              {row.errorCode && (
                <p className="max-w-xl text-sm leading-7 text-muted-foreground">
                  {row.errorCode}
                </p>
              )}
              {row.state === "PENDING" && (
                <p className="max-w-xl text-xs leading-6 text-muted-foreground">
                  Eligible for delivery from{" "}
                  {new Intl.DateTimeFormat("en-GB", {
                    dateStyle: "medium",
                    timeStyle: "short",
                    timeZone: "Asia/Colombo",
                  }).format(new Date(row.availableAt))}{" "}
                  (Sri Lanka time). Waiting for a worker or Sync now.
                </p>
              )}
            </div>
            <SheetsControls
              id={row.id}
              disabled={
                data.configuration !== "ready" || row.state === "PROCESSING"
              }
            />
          </li>
        ))}
        {!data.rows.length && (
          <li className="p-8 text-sm leading-7 text-muted-foreground">
            No sync records match these filters. New registrations are queued
            automatically; use the event import for older records.
          </li>
        )}
      </ul>
      <nav
        aria-label="Sheet sync pagination"
        className="flex justify-between gap-3"
      >
        {data.page > 1 ? (
          <Link
            href={pageHref(data.page - 1)}
            className={buttonVariants({ variant: "outline" })}
          >
            Previous
          </Link>
        ) : (
          <Button variant="outline" disabled>
            Previous
          </Button>
        )}
        {data.page < data.totalPages ? (
          <Link
            href={pageHref(data.page + 1)}
            className={buttonVariants({ variant: "outline" })}
          >
            Next
          </Link>
        ) : (
          <Button variant="outline" disabled>
            Next
          </Button>
        )}
      </nav>
    </section>
  );
}
export default function SheetsPage({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  return (
    <Suspense fallback={<WorkspaceLoading />}>
      <SheetStatus searchParams={searchParams} />
    </Suspense>
  );
}
