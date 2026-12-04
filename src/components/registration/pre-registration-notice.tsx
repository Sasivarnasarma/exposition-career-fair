"use client";

import { useEffect, useRef, useState } from "react";
import { Dialog } from "radix-ui";
import { ClipboardList, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { site } from "@/config/site";

const noticeKey = `industrial-week-${site.year}:pre-registration-notice-seen`;

export function PreRegistrationNotice() {
  const [open, setOpen] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(noticeKey) === "seen") return;
    } catch {
      // The notice remains available when browser storage is restricted.
    }
    const frame = window.requestAnimationFrame(() => {
      try {
        window.sessionStorage.setItem(noticeKey, "seen");
      } catch {
        // Storage availability must not block the registration form.
      }
      setOpen(true);
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none" />
        <Dialog.Content
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            title.current?.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            document
              .getElementById("registration-introduction")
              ?.focus({ preventScroll: true });
          }}
          className="fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl border border-primary/30 bg-card p-6 shadow-2xl sm:p-8"
        >
          <div className="mb-6 flex items-start justify-between gap-4">
            <span className="icon-well">
              <ClipboardList aria-hidden className="size-6" />
            </span>
            <Dialog.Close
              aria-label="Close pre-registration notice"
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <X aria-hidden className="size-5" />
            </Dialog.Close>
          </div>
          <p className="mb-3 text-sm font-medium text-primary">
            {site.name} {site.year}
          </p>
          <Dialog.Title
            ref={title}
            tabIndex={-1}
            className="font-display text-3xl leading-tight text-balance outline-none sm:text-4xl"
          >
            Start with pre-registration.
          </Dialog.Title>
          <Dialog.Description className="mt-5 text-sm leading-7 text-muted-foreground sm:text-base sm:leading-8">
            This form pre-registers you for the industry interview programme.
            The organising team will share final registration instructions
            later.
          </Dialog.Description>
          <p className="mt-4 text-sm leading-7 text-muted-foreground">
            After submitting, verify your email and keep your registration
            reference. Check your inbox for further instructions from the team.
          </p>
          <Dialog.Close asChild>
            <Button className="mt-7 w-full">
              Continue to pre-registration
            </Button>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
