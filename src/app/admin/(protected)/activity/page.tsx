import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { headers } from "next/headers";
import { connection } from "next/server";
import {
  ArrowLeft,
  ArrowRight,
  History,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { authenticatedAdmin } from "@/server/auth/permissions";
import {
  getAuditLogList,
  getAuditFilterOptions,
} from "@/server/admin/audit-log";
import {
  auditActions,
  auditActionKeys,
  auditFilterParams,
  parseAuditFilters,
} from "@/shared/audit-log";
import { AuditLogEntries } from "@/components/admin/audit-log-entries";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { WorkspaceLoading } from "@/components/admin/workspace-loading";

export const metadata: Metadata = { title: "Activity log" };
export const instant = false;
type Params = Record<string, string | string[] | undefined>;
const selectStyle =
  "min-h-11 w-full min-w-0 rounded-xl border border-input bg-background px-3 py-2 text-base text-foreground sm:text-sm";
async function Activity({ searchParams }: { searchParams: Promise<Params> }) {
  await connection();
  const requestHeaders = await headers();
  if (!(await authenticatedAdmin(requestHeaders, "audit:read")))
    return (
      <section className="rounded-3xl border border-border bg-card p-6 sm:p-8">
        <ShieldCheck aria-hidden className="mb-5 size-8 text-primary" />
        <h1 className="text-2xl font-semibold">
          Super-administrator access required
        </h1>
        <p className="mt-4 text-sm leading-7 text-muted-foreground">
          The activity log is available only to the super administrator.
        </p>
        <Link
          href="/admin"
          className={buttonVariants({ variant: "outline", className: "mt-6" })}
        >
          Return to overview
        </Link>
      </section>
    );
  let filters;
  try {
    filters = parseAuditFilters(await searchParams);
  } catch (error) {
    return (
      <section className="rounded-3xl border border-border bg-card p-6 sm:p-8">
        <h1 className="text-2xl font-semibold">Check your activity filters</h1>
        <p
          role="alert"
          className="mt-4 text-sm leading-7 text-muted-foreground"
        >
          {error instanceof Error
            ? error.message
            : "One or more filters are invalid."}
        </p>
        <Link
          href="/admin/activity"
          className={buttonVariants({ className: "mt-6" })}
        >
          Clear filters
        </Link>
      </section>
    );
  }
  const [data, options] = await Promise.all([
    getAuditLogList(requestHeaders, filters),
    getAuditFilterOptions(requestHeaders),
  ]);
  const query = auditFilterParams({ ...filters, page: 1 });
  const filtered = query.size > 0;
  const pageHref = (page: number) =>
    `/admin/activity?${auditFilterParams({ ...filters, page })}`;
  return (
    <section className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="eyebrow">Organiser history</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            Activity log
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-muted-foreground">
            Review registration changes, team access and CSV exports. Activity
            records are read-only.
          </p>
        </div>
        <div className="flex items-center gap-3 rounded-2xl border border-primary/20 bg-primary/5 px-5 py-3">
          <History aria-hidden className="size-5 text-primary" />
          <div>
            <p className="text-2xl font-semibold tabular-nums">
              {data.total.toLocaleString("en")}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {filtered ? "Matching activities" : "Recorded activities"}
            </p>
          </div>
        </div>
      </div>
      <form
        key={query.toString()}
        action="/admin/activity"
        method="get"
        aria-label="Activity filters"
        className="rounded-2xl border border-border bg-card p-5 sm:p-6"
      >
        <p className="mb-5 flex items-center gap-2 text-sm font-medium text-primary">
          <SlidersHorizontal aria-hidden className="size-4" />
          Filter activity
        </p>
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          <label className="grid min-w-0 gap-3 text-xs font-medium text-muted-foreground">
            From date
            <Input
              type="date"
              name="from"
              defaultValue={filters.from}
              max={filters.to}
            />
          </label>
          <label className="grid min-w-0 gap-3 text-xs font-medium text-muted-foreground">
            To date
            <Input
              type="date"
              name="to"
              defaultValue={filters.to}
              min={filters.from}
            />
          </label>
          <label className="grid min-w-0 gap-3 text-xs font-medium text-muted-foreground">
            Administrator
            <select
              name="actorId"
              defaultValue={filters.actorId ?? ""}
              className={selectStyle}
            >
              <option value="">All administrators</option>
              <option value="former">Former administrator / system</option>
              {filters.actorId &&
                filters.actorId !== "former" &&
                !options.administrators.some(
                  (actor) => actor.id === filters.actorId,
                ) && (
                  <option value={filters.actorId}>
                    Selected administrator
                  </option>
                )}
              {options.administrators.map((actor) => (
                <option key={actor.id} value={actor.id}>
                  {actor.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid min-w-0 gap-3 text-xs font-medium text-muted-foreground">
            Action
            <select
              name="action"
              defaultValue={filters.action ?? ""}
              className={selectStyle}
            >
              <option value="">All actions</option>
              {auditActionKeys.map((action) => (
                <option key={action} value={action}>
                  {auditActions[action]}
                </option>
              ))}
              <option value="other">Other recorded activity</option>
            </select>
          </label>
          <label className="grid min-w-0 gap-3 text-xs font-medium text-muted-foreground">
            Event
            <select
              name="eventId"
              defaultValue={filters.eventId ?? ""}
              className={selectStyle}
            >
              <option value="">All events and team activity</option>
              {filters.eventId &&
                !options.events.some(
                  (event) => event.id === filters.eventId,
                ) && (
                  <option value={filters.eventId}>
                    Selected event (no longer available)
                  </option>
                )}
              {options.events.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.name}
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-wrap items-end gap-3">
            <Button type="submit">Apply filters</Button>
            <Link
              href="/admin/activity"
              className={buttonVariants({ variant: "outline" })}
            >
              Clear filters
            </Link>
          </div>
        </div>
        <p className="mt-5 text-xs leading-6 text-muted-foreground">
          Dates and times use Sri Lanka time. Both selected dates are included.
          Event filters show activity linked to that event; team actions may
          have no event.
        </p>
      </form>
      {data.rows.length ? (
        <>
          <AuditLogEntries rows={data.rows} />
          <nav
            aria-label="Activity pagination"
            className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-4 sm:p-5"
          >
            <p className="text-xs leading-6 text-muted-foreground">
              Showing {(data.page - 1) * data.pageSize + 1}–
              {Math.min(data.page * data.pageSize, data.total)} of{" "}
              {data.total.toLocaleString("en")}
            </p>
            <div className="flex items-center gap-3">
              {data.page > 1 ? (
                <Link
                  href={pageHref(data.page - 1)}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  <ArrowLeft aria-hidden className="size-4" />
                  Previous
                </Link>
              ) : (
                <Button variant="outline" size="sm" disabled>
                  Previous
                </Button>
              )}
              <span className="text-xs text-muted-foreground">
                {data.page} / {data.totalPages}
              </span>
              {data.page < data.totalPages ? (
                <Link
                  href={pageHref(data.page + 1)}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Next
                  <ArrowRight aria-hidden className="size-4" />
                </Link>
              ) : (
                <Button variant="outline" size="sm" disabled>
                  Next
                </Button>
              )}
            </div>
          </nav>
        </>
      ) : (
        <div className="rounded-3xl border border-border bg-card px-6 py-16 text-center">
          <History aria-hidden className="mx-auto size-10 text-primary/60" />
          <h2 className="mt-6 text-xl font-semibold">
            {filtered
              ? "No activity matches these filters"
              : "No activity recorded yet"}
          </h2>
          <p className="mx-auto mt-3 max-w-lg text-sm leading-7 text-muted-foreground">
            {filtered
              ? "Try a wider date range, select another administrator or clear the filters."
              : "Recorded registration changes, team actions and exports will appear here."}
          </p>
          {filtered && (
            <Link
              href="/admin/activity"
              className={buttonVariants({
                variant: "outline",
                className: "mt-6",
              })}
            >
              Clear filters
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
export default function ActivityPage({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  return (
    <Suspense fallback={<WorkspaceLoading />}>
      <Activity searchParams={searchParams} />
    </Suspense>
  );
}
