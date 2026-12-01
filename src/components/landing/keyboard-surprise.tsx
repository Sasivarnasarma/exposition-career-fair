"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { routes } from "@/config/routes";

const letters = [
  "M20 55H55M20 55V125H55M20 90H48",
  "M70 55L105 125M105 55L70 125",
  "M120 125V55H140Q160 55 160 75T140 95H120",
  "M190 55C163 55 163 125 190 125S217 55 190 55Z",
  "M255 60Q225 43 225 73Q225 90 240 90T255 108Q255 137 225 120",
  "M275 55H305M290 55V125M275 125H305",
  "M320 55H360M340 55V125",
  "M375 55H405M390 55V125M375 125H405",
  "M440 55C413 55 413 125 440 125S467 55 440 55Z",
  "M475 125V55L510 125V55",
];
const stars = [
  [20, 55],
  [55, 55],
  [20, 90],
  [48, 90],
  [20, 125],
  [55, 125],
  [70, 55],
  [105, 125],
  [105, 55],
  [70, 125],
  [120, 125],
  [120, 55],
  [140, 55],
  [160, 75],
  [140, 95],
  [190, 55],
  [190, 125],
  [255, 60],
  [240, 90],
  [225, 120],
  [275, 55],
  [305, 55],
  [290, 90],
  [275, 125],
  [305, 125],
  [320, 55],
  [360, 55],
  [340, 125],
  [375, 55],
  [405, 55],
  [390, 90],
  [375, 125],
  [405, 125],
  [440, 55],
  [440, 125],
  [475, 125],
  [475, 55],
  [510, 125],
  [510, 55],
];

export function KeyboardSurprise() {
  const sequence = useRef({ value: "", last: 0 });
  const [visible, setVisible] = useState(false);
  const [discovery, setDiscovery] = useState(0);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (window.location.pathname !== routes.home) return;
      if (event.key === "Escape") {
        setVisible(false);
        sequence.current.value = "";
        return;
      }
      if (
        event.defaultPrevented ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.repeat ||
        event.isComposing ||
        event.key.length !== 1 ||
        (event.target instanceof Element &&
          event.target.closest(
            'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="combobox"], [role="dialog"], [role="alertdialog"]',
          ))
      ) {
        sequence.current.value = "";
        return;
      }
      const now = performance.now();
      const previous =
        now - sequence.current.last < 1500 ? sequence.current.value : "";
      sequence.current = {
        value: (previous + event.key.toUpperCase()).slice(-4),
        last: now,
      };
      if (sequence.current.value === "EXPO") {
        sequence.current.value = "";
        setVisible(true);
        setDiscovery((value) => value + 1);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!visible) return;
    const timer = window.setTimeout(() => setVisible(false), 6500);
    return () => window.clearTimeout(timer);
  }, [visible, discovery]);

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed inset-x-4 bottom-[max(1.5rem,env(safe-area-inset-bottom))] z-50 mx-auto max-w-xl"
    >
      {visible && (
        <div
          key={discovery}
          className="pointer-events-auto relative overflow-hidden rounded-3xl border border-primary/30 bg-card px-6 pt-10 pb-6 shadow-2xl sm:px-8 sm:pb-7"
        >
          <svg
            aria-hidden
            viewBox="0 0 530 180"
            className="h-auto w-full text-primary"
          >
            {letters.map((path, index) => (
              <path
                key={path}
                d={path}
                fill="none"
                stroke="currentColor"
                strokeWidth={1.25}
                strokeLinecap="round"
                strokeLinejoin="round"
                pathLength={1}
                strokeDasharray={1}
                className="motion-safe:animate-[constellation-trace_1200ms_ease-out_both]"
                style={{ animationDelay: `${index * 45}ms` }}
              />
            ))}
            {stars.map(([x, y], index) => (
              <circle
                key={`${x}-${y}`}
                cx={x}
                cy={y}
                r={2}
                fill="currentColor"
                className="motion-safe:animate-[constellation-star_900ms_ease-out_both]"
                style={{ animationDelay: `${(index % 8) * 70}ms` }}
              />
            ))}
          </svg>
          <p className="mx-auto max-w-xs text-center text-sm leading-6 text-balance text-foreground">
            You found the Exposition constellation.
          </p>
          <button
            type="button"
            aria-label="Close constellation"
            onClick={() => setVisible(false)}
            className="absolute top-2 right-2 inline-flex size-11 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-secondary hover:text-primary"
          >
            <X aria-hidden className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
}
