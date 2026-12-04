"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Handshake, X } from "lucide-react";
import { routes } from "@/config/routes";

export function BrandLink({ children }: { children: ReactNode }) {
  const clicks = useRef({ count: 0, last: 0 });
  const [discovered, setDiscovered] = useState(false);

  useEffect(() => {
    if (!discovered) return;
    const timer = window.setTimeout(() => setDiscovered(false), 6000);
    return () => window.clearTimeout(timer);
  }, [discovered]);

  return (
    <>
      <Link
        href={routes.home}
        aria-label="Exposition Industrial Week home"
        className="inline-flex shrink-0 flex-col gap-1 rounded-lg"
        onClick={(event) => {
          if (
            window.location.pathname !== routes.home ||
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
          )
            return;
          const now = performance.now();
          clicks.current.count =
            now - clicks.current.last < 2000 ? clicks.current.count + 1 : 1;
          clicks.current.last = now;
          if (clicks.current.count === 5) {
            event.preventDefault();
            clicks.current.count = 0;
            setDiscovered(true);
          }
        }}
      >
        {children}
      </Link>
      <div
        aria-live="polite"
        aria-atomic="true"
        className="pointer-events-none fixed right-4 bottom-[max(1.5rem,env(safe-area-inset-bottom))] left-4 z-50 mx-auto max-w-sm sm:right-6 sm:left-auto sm:mx-0"
      >
        {discovered && (
          <div className="pointer-events-auto flex items-center gap-4 rounded-2xl border border-primary/30 bg-card p-4 text-foreground shadow-2xl">
            <Handshake
              aria-hidden
              className="size-8 shrink-0 text-primary motion-safe:animate-[handshake-greeting_600ms_ease-in-out_2]"
              strokeWidth={1.5}
            />
            <p className="text-sm leading-6">
              Every opportunity starts with a hello.
            </p>
            <button
              type="button"
              aria-label="Close handshake message"
              onClick={() => setDiscovered(false)}
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-secondary hover:text-primary"
            >
              <X aria-hidden className="size-4" />
            </button>
          </div>
        )}
      </div>
    </>
  );
}
