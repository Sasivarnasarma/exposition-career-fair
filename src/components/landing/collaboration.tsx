import Image from "next/image";
import { Reveal } from "./reveal";

export function Collaboration({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <div className="flex items-center gap-4 rounded-2xl border border-primary/20 bg-card p-4 sm:gap-5">
        <div className="flex w-28 shrink-0 items-center rounded-xl border border-primary/50 bg-white p-3 sm:w-36 sm:p-4">
          <Image
            src="/images/brand/ieee-sri-lanka.png"
            alt="IEEE Sri Lanka Section"
            width={1001}
            height={400}
            sizes="112px"
            className="h-auto w-full"
          />
        </div>
        <div className="min-w-0">
          <p className="text-xs leading-5 text-primary">
            In collaboration with
          </p>
          <p className="mt-1 text-sm leading-6 font-medium">IEEE Sri Lanka</p>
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
        <div aria-hidden className="absolute inset-y-0 left-0 w-1 bg-primary" />
        <div className="grid items-center gap-8 px-6 py-8 sm:px-10 sm:py-12 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-14">
          <div className="relative mx-auto w-full max-w-sm rounded-2xl border border-primary/50 bg-white px-7 py-9 sm:px-10 sm:py-12">
            <Image
              src="/images/brand/ieee-sri-lanka.png"
              alt="IEEE Sri Lanka Section"
              width={1001}
              height={400}
              sizes="(max-width: 640px) 80vw, 384px"
              className="h-auto w-full"
            />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-primary">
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
