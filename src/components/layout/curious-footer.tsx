"use client";

import { Popover } from "radix-ui";
import { Star, X } from "lucide-react";

export function CuriousFooter() {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label="Discover a little encouragement"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-primary/70 transition-colors hover:bg-primary/10 hover:text-primary"
        >
          <Star aria-hidden className="size-4 fill-primary/15" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="top"
          align="start"
          sideOffset={12}
          collisionPadding={20}
          aria-label="A little encouragement"
          className="z-50 flex w-80 max-w-[calc(100vw-2.5rem)] items-start gap-2 rounded-2xl border border-primary/30 bg-card p-4 text-sm leading-6 text-foreground shadow-2xl"
        >
          <p className="min-w-0 flex-1 py-2.5 pl-1 text-pretty">
            <span className="block font-medium">
              You’ve got an eye for detail.
            </span>
            <span className="mt-1 block text-muted-foreground">
              Employers like that.
            </span>
          </p>
          <Popover.Close
            aria-label="Close encouragement"
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-secondary hover:text-primary"
          >
            <X aria-hidden className="size-4" />
          </Popover.Close>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
