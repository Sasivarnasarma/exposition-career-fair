"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";

const sparks = [
  "top-[8%] left-[15%]",
  "top-[18%] right-[12%]",
  "bottom-[15%] left-[12%]",
  "right-[18%] bottom-[8%]",
];

export function NotFoundRescue() {
  const [found, setFound] = useState(false);

  return (
    <>
      <button
        type="button"
        aria-label={
          found ? "Found you. Show 404 again" : "404. Find a little surprise"
        }
        aria-pressed={found}
        onClick={() => setFound((value) => !value)}
        className="relative block w-full rounded-3xl text-center font-display text-[clamp(8rem,24vw,20rem)] leading-none tracking-[-0.07em]"
      >
        <span
          aria-hidden
          className={`block gold-text transition-opacity duration-300 ${found ? "opacity-0" : "opacity-100"}`}
        >
          404
        </span>
        <span
          aria-hidden
          className={`pointer-events-none absolute inset-0 flex items-center justify-center text-[clamp(3rem,8vw,6rem)] leading-[1.05] tracking-[-0.045em] text-primary transition-opacity duration-300 ${found ? "opacity-100" : "opacity-0"}`}
        >
          Found
          <br />
          you.
        </span>
        {found &&
          sparks.map((position, index) => (
            <Sparkles
              key={position}
              aria-hidden
              className={`pointer-events-none absolute size-5 text-primary motion-safe:animate-[rescue-spark_900ms_ease-out_both] motion-reduce:hidden sm:size-7 ${position}`}
              style={{ animationDelay: `${index * 80}ms` }}
            />
          ))}
      </button>
      <span role="status" className="sr-only">
        {found ? "Found you. Your next conversation is waiting." : ""}
      </span>
    </>
  );
}
