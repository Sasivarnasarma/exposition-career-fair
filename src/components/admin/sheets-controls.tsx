"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
export function SheetsControls({
  id,
  eventId,
  disabled = false,
}: {
  id?: string;
  eventId?: string;
  disabled?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const [failure, setFailure] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  async function run() {
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    setBusy(true);
    setMessage("");
    setFailure(false);
    let cursor: string | undefined,
      queued = 0;
    try {
      do {
        const response = await fetch("/api/admin/sheets", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            id
              ? { action: "sync-now", id }
              : { action: "backfill", eventId, cursor },
          ),
          signal: AbortSignal.any([request.signal, AbortSignal.timeout(40000)]),
        });
        const result = await response.json();
        if (!response.ok)
          throw new Error(
            result.error?.message || "Could not queue the sync. Try again.",
          );
        queued += result.queued;
        cursor = result.nextCursor || undefined;
        if (id) {
          if (result.delivery === "synced")
            setMessage("Synced to Google Sheets successfully.");
          else if (result.delivery === "processing")
            setMessage(
              "This record is being synced. Refresh the status shortly.",
            );
          else {
            setFailure(true);
            setMessage(
              "Google did not confirm the sync. The record remains queued for retry; check the deployment and configuration.",
            );
          }
        } else
          setMessage(
            `${queued} records queued${cursor ? "; continuing…" : "."}`,
          );
      } while (cursor);
      setConfirm(false);
      router.refresh();
    } catch (error) {
      if (request.signal.aborted) return;
      setFailure(true);
      setMessage(
        `${queued ? `${queued} records queued. ` : ""}${error instanceof Error ? error.message : "Could not queue the sync."}`,
      );
    } finally {
      if (!request.signal.aborted) setBusy(false);
    }
  }
  return (
    <div className="space-y-3">
      {confirm && (
        <p className="max-w-lg text-sm leading-7 text-muted-foreground">
          Queue all records for this event? Active registrations are copied to
          the private sheet; records in the bin are removed. Repeating this
          action updates existing rows.
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={disabled || busy}
          onClick={() => (!id && !confirm ? setConfirm(true) : run())}
        >
          {busy ? (
            <LoaderCircle
              aria-hidden
              className="size-4 animate-spin motion-reduce:animate-none"
            />
          ) : (
            <RefreshCw aria-hidden className="size-4" />
          )}
          {busy
            ? id
              ? "Syncing…"
              : "Queueing…"
            : id
              ? "Sync now"
              : confirm
                ? "Confirm event sync"
                : "Sync existing registrations"}
        </Button>
        {confirm && !busy && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => setConfirm(false)}
          >
            Cancel
          </Button>
        )}
      </div>
      {message && (
        <p
          role={failure ? "alert" : "status"}
          className={`text-sm leading-6 ${failure ? "text-destructive" : "text-muted-foreground"}`}
        >
          {message}
        </p>
      )}
    </div>
  );
}
