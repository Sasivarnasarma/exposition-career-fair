"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

const storageKey = "exposition-industrial-week:celebration";
const pieces = Array.from({ length: 28 }, (_, index) => ({
  left: (index * 37) % 100,
  drift: ((index * 19) % 31) - 15,
  delay: (index % 7) * 45,
  duration: 1400 + (index % 5) * 120,
  turn: index % 2 ? -160 : 180,
}));

export function queueRegistrationCelebration() {
  try {
    window.sessionStorage.setItem(storageKey, "pending");
  } catch {
    // Optional decoration must never prevent navigation to a saved receipt.
  }
}

export function RegistrationCelebration() {
  const eligible = useRef<boolean | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (eligible.current === null) {
      eligible.current = false;
      try {
        eligible.current =
          window.sessionStorage.getItem(storageKey) === "pending";
        window.sessionStorage.removeItem(storageKey);
      } catch {
        return;
      }
    }
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!eligible.current || preference.matches) return;
    const frame = window.requestAnimationFrame(() => setPlaying(true));
    const timer = window.setTimeout(() => setPlaying(false), 2400);
    const stop = () => {
      if (preference.matches) setPlaying(false);
    };
    preference.addEventListener("change", stop);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      preference.removeEventListener("change", stop);
    };
  }, []);

  if (!playing) return null;
  return (
    <div
      aria-hidden="true"
      data-registration-celebration
      className="pointer-events-none fixed inset-0 z-50 overflow-hidden motion-reduce:hidden"
    >
      {pieces.map((piece, index) => (
        <span
          key={index}
          className={`absolute -top-4 animate-[registration-confetti_1800ms_ease-in_both] bg-primary ${index % 3 === 0 ? "size-1.5 rounded-full" : "h-3 w-1 rounded-sm"} ${index % 2 ? "opacity-60" : "opacity-100"}`}
          style={
            {
              left: `${piece.left}%`,
              animationDelay: `${piece.delay}ms`,
              animationDuration: `${piece.duration}ms`,
              "--celebration-drift": `${piece.drift}vw`,
              "--celebration-turn": `${piece.turn}deg`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
