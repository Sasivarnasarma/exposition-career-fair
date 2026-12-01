import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, MailCheck } from "lucide-react";
import { Brand } from "@/components/layout/brand";
import { buttonVariants } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { site } from "@/config/site";

export const metadata: Metadata = {
  title: "Page not found",
  description: "Find your way back to Exposition Career Fair.",
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <div className="relative isolate flex min-h-svh flex-col">
      <div
        aria-hidden
        className="hero-halo pointer-events-none absolute inset-0 -z-10"
      />
      <header className="site-container flex min-h-24 items-center justify-between gap-4 border-b border-border py-5 sm:py-6">
        <Brand />
        <p className="text-right text-xs text-muted-foreground">
          Page not found
        </p>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="site-container flex flex-1 items-center py-12 sm:py-20"
      >
        <section
          aria-labelledby="not-found-title"
          className="grid w-full items-center gap-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-16"
        >
          <div className="hero-enter min-w-0">
            <div
              aria-hidden="true"
              className="gold-text text-center font-display text-[clamp(8rem,24vw,20rem)] leading-none tracking-[-0.07em]"
            >
              404
            </div>
            <p className="mt-7 text-center text-xs leading-6 text-muted-foreground">
              A small detour. The fair is still this way.
            </p>
          </div>

          <div className="hero-enter hero-enter-1 min-w-0">
            <p className="eyebrow">404 · Page not found</p>
            <h1
              id="not-found-title"
              className="mt-4 max-w-[17ch] font-display text-4xl leading-[1.1] sm:text-5xl xl:text-6xl"
            >
              Let’s get you back to the fair.
            </h1>
            <p className="mt-6 max-w-[43ch] text-sm leading-7 text-muted-foreground sm:text-base sm:leading-8">
              This link may be out of date, or the address may be incorrect.
              Return to the Career Fair to find what you need.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Link href={routes.home} className={buttonVariants()}>
                <ArrowLeft aria-hidden />
                Back to the Career Fair
              </Link>
              <Link
                href={routes.register}
                className={buttonVariants({ variant: "outline" })}
              >
                Register
                <ArrowUpRight aria-hidden />
              </Link>
            </div>
            <div className="mt-8 border-t border-border pt-5">
              <p className="text-xs text-muted-foreground">
                Already registered?
              </p>
              <Link
                href={routes.verifyEmail}
                className="mt-1 inline-flex min-h-11 items-center gap-2 rounded-lg text-sm text-primary transition-colors hover:text-foreground"
              >
                <MailCheck aria-hidden className="size-4 shrink-0" />
                Verify your email
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-container flex flex-col gap-2 border-t border-border py-5 text-xs leading-6 text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <p>Exposition Career Fair · {site.edition}</p>
        {site.contactEmail && (
          <a
            href={`mailto:${site.contactEmail}`}
            className="inline-flex min-h-11 items-center gap-2 self-start rounded-lg transition-colors hover:text-primary"
          >
            Contact the organisers
            <ArrowUpRight aria-hidden className="size-3.5 shrink-0" />
          </a>
        )}
      </footer>
    </div>
  );
}
