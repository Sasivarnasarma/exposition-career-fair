"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Dialog } from "radix-ui";
import { ArrowUpRight, LoaderCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  formatAuditTime,
  type AuditLogEntry,
  type AuditLogDetail,
  type AuditTarget,
} from "@/shared/audit-log";

function Target({ target }: { target: AuditTarget }) {
  return (
    <div className="min-w-0 text-sm leading-6 wrap-break-word">
      {target.href ? (
        <Link
          href={target.href}
          prefetch={false}
          className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-md py-2 text-primary underline-offset-4 hover:underline"
        >
          <span className="min-w-0 wrap-break-word">{target.label}</span>
          <ArrowUpRight aria-hidden className="size-3.5 shrink-0" />
        </Link>
      ) : (
        <span className="text-muted-foreground">{target.label}</span>
      )}
      {target.state && (
        <p className="text-xs text-muted-foreground">{target.state}</p>
      )}
    </div>
  );
}
export function AuditLogEntries({ rows }: { rows: AuditLogEntry[] }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<AuditLogDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  async function open(id: string, button: HTMLButtonElement | null) {
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    trigger.current = button;
    setSelected(id);
    setDetail(null);
    setError("");
    setLoading(true);
    try {
      const response = await fetch(
        `/api/admin/activity/${encodeURIComponent(id)}`,
        { cache: "no-store", signal: request.signal },
      );
      const value = await response.json();
      if (!response.ok)
        throw new Error(
          value.error?.message || "Could not load this activity. Try again.",
        );
      if (!request.signal.aborted) setDetail(value);
    } catch (failure) {
      if (!request.signal.aborted)
        setError(
          failure instanceof Error
            ? failure.message
            : "Could not load this activity.",
        );
    } finally {
      if (!request.signal.aborted) setLoading(false);
    }
  }
  const detailsButton = (row: AuditLogEntry) => (
    <Button
      variant="outline"
      size="sm"
      aria-label={`View activity details: ${row.description}`}
      onClick={(event) => open(row.id, event.currentTarget)}
    >
      Details
    </Button>
  );
  return (
    <>
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <ul
          aria-label="Activity records"
          className="divide-y divide-border lg:hidden"
        >
          {rows.map((row) => (
            <li key={row.id} className="space-y-4 p-5">
              <time
                dateTime={row.createdAt}
                className="text-xs text-muted-foreground"
              >
                {formatAuditTime(row.createdAt)}
              </time>
              <h2 className="text-base leading-7 font-semibold">
                {row.description}
              </h2>
              <p className="text-sm text-muted-foreground">
                {row.administrator}
                {row.actorNote && (
                  <span className="mt-1 block text-xs">{row.actorNote}</span>
                )}
              </p>
              <Target target={row.target} />
              {detailsButton(row)}
            </li>
          ))}
        </ul>
        <div className="hidden overflow-x-auto lg:block">
          <table className="w-full min-w-[800px] text-left text-sm">
            <caption className="sr-only">
              Administrator activity. Times are in Sri Lanka time.
            </caption>
            <thead className="border-b border-border bg-secondary/30 text-xs text-muted-foreground">
              <tr>
                {[
                  "When",
                  "Administrator",
                  "Activity",
                  "Affected record",
                  "Details",
                ].map((label) => (
                  <th key={label} scope="col" className="px-5 py-4 font-medium">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => (
                <tr key={row.id} className="align-top">
                  <td className="px-5 py-5 text-xs leading-6 whitespace-nowrap text-muted-foreground">
                    <time dateTime={row.createdAt}>
                      {formatAuditTime(row.createdAt)}
                    </time>
                  </td>
                  <td className="max-w-44 px-5 py-5 leading-6 wrap-break-word">
                    {row.administrator}
                    {row.actorNote && (
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {row.actorNote}
                      </span>
                    )}
                  </td>
                  <td className="max-w-64 px-5 py-5 leading-6">
                    {row.description}
                  </td>
                  <td className="max-w-56 px-5 py-3">
                    <Target target={row.target} />
                  </td>
                  <td className="px-5 py-4">{detailsButton(row)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <Dialog.Root
        open={selected !== null}
        onOpenChange={(value) => {
          if (!value) {
            controller.current?.abort();
            setSelected(null);
          }
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm" />
          <Dialog.Content
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              if (trigger.current?.isConnected)
                trigger.current.focus({ preventScroll: true });
            }}
            className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-2xl"
          >
            <div className="flex shrink-0 items-start justify-between gap-4 border-b border-border p-5 sm:p-7">
              <div>
                <Dialog.Title className="text-xl font-semibold">
                  Activity details
                </Dialog.Title>
                <Dialog.Description className="mt-3 text-sm leading-6 text-muted-foreground">
                  Read-only history. All times are shown in Sri Lanka time.
                </Dialog.Description>
              </div>
              <Dialog.Close
                aria-label="Close activity details"
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-muted-foreground hover:bg-secondary"
              >
                <X aria-hidden className="size-5" />
              </Dialog.Close>
            </div>
            <div className="min-h-0 space-y-6 overflow-y-auto overscroll-contain p-5 sm:p-7">
              {loading && (
                <p
                  role="status"
                  className="flex items-center gap-3 text-sm text-muted-foreground"
                >
                  <LoaderCircle
                    aria-hidden
                    className="size-4 animate-spin motion-reduce:animate-none"
                  />
                  Loading activity details…
                </p>
              )}
              {error && (
                <div className="space-y-4">
                  <p
                    role="alert"
                    className="text-sm leading-7 text-destructive"
                  >
                    {error}
                  </p>
                  <Button
                    variant="outline"
                    onClick={() => selected && open(selected, trigger.current)}
                  >
                    Try again
                  </Button>
                </div>
              )}
              {detail && (
                <>
                  <h2 className="text-xl leading-8 font-semibold text-primary">
                    {detail.description}
                  </h2>
                  <dl className="grid gap-6 sm:grid-cols-2">
                    <div>
                      <dt className="text-xs text-muted-foreground">When</dt>
                      <dd className="mt-2 text-sm leading-6">
                        <time dateTime={detail.createdAt}>
                          {formatAuditTime(detail.createdAt)}
                        </time>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        Recorded administrator
                      </dt>
                      <dd className="mt-2 text-sm leading-6 wrap-break-word">
                        {detail.administrator}
                        {detail.actorNote && (
                          <span className="block text-xs text-muted-foreground">
                            {detail.actorNote}
                          </span>
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        Outcome at the time
                      </dt>
                      <dd className="mt-2 text-sm leading-6">
                        {detail.outcome}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        Affected record
                      </dt>
                      <dd className="mt-2">
                        <Target target={detail.target} />
                      </dd>
                    </div>
                    {detail.context.map((item) => (
                      <div key={item.label} className="sm:col-span-2">
                        <dt className="text-xs text-muted-foreground">
                          {item.label}
                        </dt>
                        <dd className="mt-2 text-sm leading-7 wrap-break-word">
                          {item.value}
                        </dd>
                      </div>
                    ))}
                    {detail.related.map((item) => (
                      <div key={item.label} className="sm:col-span-2">
                        <dt className="text-xs text-muted-foreground">
                          {item.label}
                        </dt>
                        <dd className="mt-2">
                          <Target target={item.target} />
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <p className="border-t border-border pt-5 font-mono text-xs leading-6 break-all text-muted-foreground">
                    Activity reference: {detail.id}
                  </p>
                </>
              )}
            </div>
            <div className="flex shrink-0 justify-end border-t border-border p-4 sm:px-7">
              <Dialog.Close asChild>
                <Button variant="outline" className="max-sm:w-full">
                  Close
                </Button>
              </Dialog.Close>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
