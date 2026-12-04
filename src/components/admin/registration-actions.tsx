"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { LoaderCircle, RotateCcw, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { getRestoreComparison } from "@/server/admin/registration-lifecycle";

type Comparison = Awaited<ReturnType<typeof getRestoreComparison>>;
type Props = {
  id: string;
  reference: string;
  fullName: string;
  email: string;
  eventId: string;
  deletedAt: string | null;
  canPurge: boolean;
};
export function RegistrationActions(record: Props) {
  const router = useRouter();
  const [action, setAction] = useState<"trash" | "restore" | "purge" | null>(
    null,
  );
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const endpoint = `/api/admin/registrations/${encodeURIComponent(record.id)}/lifecycle`;
  const conflict = comparison?.conflict;
  async function loadComparison() {
    setComparison(null);
    setError("");
    setLoading(true);
    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok)
        throw new Error(
          data.error?.message || "Could not load the comparison. Try again.",
        );
      setComparison(data);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Could not load the comparison.",
      );
    } finally {
      setLoading(false);
    }
  }
  async function open(next: "trash" | "restore" | "purge") {
    setError("");
    setNotice("");
    setConfirmation("");
    setComparison(null);
    setAction(next);
    if (next === "restore") await loadComparison();
  }
  async function submit(
    next: "trash" | "restore" | "purge" | "replace" | "keep-current",
  ) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: next,
          reference: record.reference,
          ...(["replace", "keep-current"].includes(next)
            ? { expectedActiveId: conflict?.activeId }
            : {}),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 409 && action === "restore")
          await loadComparison();
        throw new Error(
          result.error?.message ||
            "The registration could not be updated. Try again.",
        );
      }
      setAction(null);
      setNotice(
        next === "trash"
          ? "Registration moved to the bin."
          : next === "purge"
            ? "Registration permanently deleted."
            : next === "keep-current"
              ? "Current registration kept. The older record remains in the bin."
              : "Registration restored.",
      );
      if (next === "purge")
        router.replace(
          `/admin/registrations?status=bin&eventId=${encodeURIComponent(record.eventId)}`,
        );
      router.refresh();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "The registration could not be updated.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="rounded-2xl border border-border bg-card p-5 sm:p-6"
      aria-label="Registration actions"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2
            id="registration-actions-heading"
            tabIndex={-1}
            className="font-semibold outline-none"
          >
            {record.deletedAt
              ? "This registration is in the bin"
              : "Manage registration"}
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            {record.deletedAt
              ? "Excluded from candidate lists, dashboard totals and exports. A new registration may use the same email."
              : "Move this record to the bin to remove it from active registrations. You can restore it later."}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          {record.deletedAt ? (
            <>
              <Button variant="outline" onClick={() => open("restore")}>
                <RotateCcw aria-hidden />
                Restore registration
              </Button>
              {record.canPurge && (
                <Button
                  variant="outline"
                  className="border-destructive/40 text-destructive hover:bg-destructive/10"
                  onClick={() => open("purge")}
                >
                  <Trash2 aria-hidden />
                  Delete permanently
                </Button>
              )}
            </>
          ) : (
            <Button
              variant="outline"
              className="border-destructive/40 text-destructive hover:bg-destructive/10"
              onClick={() => open("trash")}
            >
              <Trash2 aria-hidden />
              Move to bin
            </Button>
          )}
        </div>
      </div>
      <p role="status" className="mt-3 text-sm leading-6 text-primary">
        {notice}
      </p>
      <Dialog.Root
        open={action !== null}
        onOpenChange={(value) => {
          if (!value && !busy) setAction(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm" />
          <Dialog.Content
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              document
                .getElementById("registration-actions-heading")
                ?.focus({ preventScroll: true });
            }}
            onEscapeKeyDown={(event) => {
              if (busy) event.preventDefault();
            }}
            onPointerDownOutside={(event) => {
              if (busy) event.preventDefault();
            }}
            className={`fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-2xl ${conflict ? "max-w-5xl" : "max-w-lg"}`}
          >
            <div className="flex items-start justify-between gap-4 border-b border-border p-5 sm:p-6">
              <div className="min-w-0">
                <Dialog.Title className="text-xl font-semibold">
                  {action === "trash"
                    ? "Move registration to the bin?"
                    : action === "purge"
                      ? "Permanently delete registration?"
                      : conflict
                        ? "Choose which registration to keep"
                        : "Restore registration"}
                </Dialog.Title>
                <Dialog.Description className="mt-3 text-sm leading-6 wrap-break-word text-muted-foreground">
                  {record.fullName} · {record.email}
                  <span className="mt-1 block font-mono text-xs break-all">
                    {record.reference}
                  </span>
                </Dialog.Description>
              </div>
              <Dialog.Close
                disabled={busy}
                aria-label="Close registration action"
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-muted-foreground hover:bg-secondary"
              >
                <X aria-hidden className="size-5" />
              </Dialog.Close>
            </div>
            <div className="min-h-0 space-y-5 overflow-y-auto p-5 sm:p-6">
              {action === "trash" && (
                <p className="text-sm leading-7 text-muted-foreground">
                  The candidate can register again using this email. Pending
                  emails will be cancelled and verification links revoked.
                  Messages already sent or being delivered cannot be recalled.
                </p>
              )}
              {action === "purge" && (
                <>
                  <p className="text-sm leading-7 text-muted-foreground">
                    This permanently removes the registration, selections,
                    consent record, verification tokens and email history. It
                    cannot be undone. An administrative audit entry remains.
                  </p>
                  <label
                    className="grid gap-3 text-sm"
                    htmlFor="purge-registration-reference"
                  >
                    Type the registration reference to confirm
                    <Input
                      id="purge-registration-reference"
                      value={confirmation}
                      onChange={(event) => setConfirmation(event.target.value)}
                      autoComplete="off"
                      spellCheck={false}
                    />
                  </label>
                </>
              )}
              {action === "restore" &&
                (loading ? (
                  <p
                    role="status"
                    className="flex items-center gap-3 text-sm text-muted-foreground"
                  >
                    <LoaderCircle
                      aria-hidden
                      className="size-4 animate-spin motion-reduce:animate-none"
                    />
                    Checking for a newer registration…
                  </p>
                ) : (
                  comparison && (
                    <>
                      <p className="text-sm leading-7 text-muted-foreground">
                        {conflict
                          ? "An active registration uses the same email for this event. Differences are highlighted. Keep the current record, or move it to the bin and restore the older record instead. Details, consent and verification are never merged."
                          : "No active registration uses this email for this event. Restore this record with its own consent and email verification status."}{" "}
                        Cancelled emails and revoked links will stay inactive.
                        Unverified candidates can request a new verification
                        email after restoration.
                      </p>
                      {conflict && (
                        <div className="overflow-x-auto rounded-xl border border-border">
                          <table className="w-full min-w-[600px] table-fixed text-left text-sm">
                            <caption className="sr-only">
                              Compare the deleted and current registration
                            </caption>
                            <thead className="bg-secondary">
                              <tr>
                                <th className="w-1/4 p-3">Detail</th>
                                <th className="p-3">In the bin</th>
                                <th className="p-3">Current registration</th>
                              </tr>
                            </thead>
                            <tbody>
                              {conflict.rows.map((row) => (
                                <tr
                                  key={row.label}
                                  className={`border-t border-border ${row.different ? "bg-primary/5" : ""}`}
                                >
                                  <th
                                    scope="row"
                                    className="p-3 align-top text-xs font-medium"
                                  >
                                    {row.label}
                                    {row.different && (
                                      <span className="mt-1 block text-primary">
                                        Different
                                      </span>
                                    )}
                                  </th>
                                  <td className="p-3 align-top wrap-break-word">
                                    {row.deleted}
                                  </td>
                                  <td className="p-3 align-top wrap-break-word">
                                    {row.current}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </>
                  )
                ))}
              {error && (
                <p
                  role="alert"
                  className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm leading-6 text-destructive"
                >
                  {error}
                </p>
              )}
              {action === "restore" && !loading && !comparison && (
                <Button variant="outline" onClick={loadComparison}>
                  Retry comparison
                </Button>
              )}
            </div>
            <div className="flex flex-wrap justify-end gap-3 border-t border-border p-5 sm:p-6 max-sm:[&>button]:w-full">
              <Dialog.Close asChild>
                <Button variant="outline" disabled={busy}>
                  Cancel
                </Button>
              </Dialog.Close>
              {action === "restore" &&
                comparison &&
                !loading &&
                (conflict ? (
                  <>
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => submit("keep-current")}
                    >
                      Keep current registration
                    </Button>
                    <Button disabled={busy} onClick={() => submit("replace")}>
                      {busy && (
                        <LoaderCircle
                          aria-hidden
                          className="size-4 animate-spin"
                        />
                      )}
                      Restore older registration instead
                    </Button>
                  </>
                ) : (
                  <Button disabled={busy} onClick={() => submit("restore")}>
                    {busy && (
                      <LoaderCircle
                        aria-hidden
                        className="size-4 animate-spin"
                      />
                    )}
                    Restore registration
                  </Button>
                ))}
              {action === "trash" && (
                <Button
                  disabled={busy}
                  onClick={() => submit("trash")}
                  className="bg-destructive text-white hover:bg-destructive/90"
                >
                  {busy && (
                    <LoaderCircle aria-hidden className="size-4 animate-spin" />
                  )}
                  Move to bin
                </Button>
              )}
              {action === "purge" && (
                <Button
                  disabled={busy || confirmation !== record.reference}
                  onClick={() => submit("purge")}
                  className="bg-destructive text-white hover:bg-destructive/90"
                >
                  {busy && (
                    <LoaderCircle aria-hidden className="size-4 animate-spin" />
                  )}
                  Delete permanently
                </Button>
              )}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </section>
  );
}
