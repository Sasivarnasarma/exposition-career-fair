import Image from "next/image";
import { Reveal } from "./reveal";

export function Collaboration({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <div className="w-full max-w-sm rounded-2xl border border-primary/20 bg-card p-4 lg:w-72">
        <p className="mb-2 text-xs leading-5 text-primary">
          In collaboration with
        </p>
        <div className="rounded-xl border border-primary/85 bg-white px-3 py-3 hover:shadow-md hover:shadow-primary/25 motion-safe:transition motion-safe:duration-200 motion-safe:hover:-translate-y-0.5 sm:px-4">
          <Image
            src="/images/brand/ieee-sri-lanka-primary.png"
            alt="IEEE Sri Lanka Section"
            width={3703}
            height={556}
            sizes="(min-width: 1024px) 220px, (min-width: 440px) 316px, calc(100vw - 100px)"
            className="h-auto w-full"
          />
        </div>
      </div>
    );
  }

  return (
    <section
      aria-labelledby="collaboration-title"
      className="site-container pb-14 sm:pb-20"
    >
      <Reveal className="relative overflow-hidden rounded-3xl border border-primary/25 bg-card">
        <div
          aria-hidden
          className="absolute top-0 left-1/2 h-0.5 w-16 -translate-x-1/2 rounded-b-full bg-primary lg:inset-y-0 lg:left-0 lg:h-auto lg:w-1 lg:translate-x-0 lg:rounded-none"
        />
        <div className="grid items-center gap-6 px-5 py-7 sm:gap-8 sm:px-10 sm:py-12 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-14">
          <div className="mx-auto w-full max-w-md rounded-2xl border border-primary/85 bg-white px-4 py-6 hover:shadow-md hover:shadow-primary/25 motion-safe:transition motion-safe:duration-200 motion-safe:hover:-translate-y-0.5 sm:px-6 sm:py-9">
            <Image
              src="/images/brand/ieee-sri-lanka-primary.png"
              alt="IEEE Sri Lanka Section"
              width={3703}
              height={556}
              sizes="(min-width: 1280px) 398px, (min-width: 1024px) 32vw, (min-width: 600px) 398px, 80vw"
              className="h-auto w-full"
            />
          </div>
          <div className="mx-auto max-w-prose min-w-0 text-center lg:mx-0 lg:max-w-none lg:text-left">
            <p className="text-sm font-medium text-balance text-primary">
              In collaboration with IEEE Sri Lanka
            </p>
            <h2
              id="collaboration-title"
              className="mt-4 font-display text-3xl leading-tight text-balance sm:text-4xl"
            >
              More connections. More possibilities.
            </h2>
            <p className="mt-5 text-justify text-sm leading-7 text-muted-foreground sm:text-base sm:leading-8">
              Established in 2003, the IEEE Sri Lanka Section brings together
              engineers, researchers, students and technology professionals
              across the country. Through technical workshops, conferences and
              networking, it supports learning and professional development.
            </p>
            <p className="mt-4 text-justify text-sm leading-7 text-muted-foreground">
              For Industrial Week 2027, Exposition and IEEE Sri Lanka are
              bringing our communities together to help undergraduates and
              recent graduates connect with industry and explore their next
              step.
            </p>
            <a
              href="https://www.ieee.lk/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Learn about IEEE Sri Lanka (opens in a new tab)"
              className="mt-4 inline-flex min-h-11 items-center rounded-lg text-sm font-medium text-primary underline decoration-primary/40 underline-offset-4 transition-colors hover:text-foreground"
            >
              Learn about IEEE Sri Lanka
            </a>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
