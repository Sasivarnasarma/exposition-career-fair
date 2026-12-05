import {
  publicPageMetadata,
  siteDescription,
  websiteStructuredData,
} from "@/config/seo";
import type { Metadata } from "next";
import {
  ArrowDown,
  ArrowUpRight,
  MessagesSquare,
  ClipboardList,
  Compass,
  MailCheck,
  UsersRound,
} from "lucide-react";
import {
  EventGallery,
  EventSlideshow,
  NextPhotoPreview,
} from "@/components/landing/event-slideshow";
import { RegistrationLink } from "@/components/landing/registration-link";
import { Reveal } from "@/components/landing/reveal";
import { site } from "@/config/site";
import { KeyboardSurprise } from "@/components/landing/keyboard-surprise";
import { Collaboration } from "@/components/landing/collaboration";

export const metadata: Metadata = publicPageMetadata(
  "/",
  `${site.name} ${site.year} | ${site.edition}`,
  siteDescription,
);

export default function Home() {
  return (
    <main id="main-content" tabIndex={-1}>
      <KeyboardSurprise />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(websiteStructuredData).replace(/</g, "\u003c"),
        }}
      />
      <section
        aria-labelledby="hero-title"
        className="site-container pt-10 pb-14 sm:pt-16 lg:pt-20 lg:pb-20"
      >
        <div className="grid items-center gap-10 sm:gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-start lg:gap-12 xl:gap-16">
          <div className="min-w-0">
            <p className="hero-enter mb-6 flex items-center gap-3 text-sm text-primary">
              <span
                aria-hidden
                className="h-px w-6 shrink-0 bg-primary/60 sm:w-8"
              />
              Exposition · {site.edition}
            </p>
            <h1
              id="hero-title"
              className="hero-enter hero-enter-1 max-w-[15ch] font-display text-[clamp(2.5rem,7.5vw,4.5rem)] leading-[1.08] lg:max-w-[14ch] lg:text-[clamp(3rem,4.8vw,4.75rem)]"
            >
              Industrial Week {site.year}
            </h1>
            <p className="hero-enter hero-enter-2 mt-7 max-w-[48ch] text-base leading-8 text-muted-foreground">
              Meet employers. Explore opportunities. Take part in interviews.
            </p>
            <p className="hero-enter hero-enter-2 mt-3 text-sm leading-7 text-muted-foreground">
              Register for the industry interview programme at Exposition
              Industrial Week. Open to undergraduates and recent graduates.
            </p>
            <div className="hero-enter hero-enter-3 mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 max-sm:[&>a:first-child]:w-full">
              <RegistrationLink />
              <a
                href="#fair-gallery"
                className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm text-foreground transition-colors hover:text-primary"
              >
                View photos{" "}
                <ArrowDown aria-hidden className="size-4 lg:-rotate-90" />
              </a>
            </div>
            <Partnerships className="hidden lg:grid" />
          </div>
          <EventGallery>
            <div
              id="fair-gallery"
              className="hero-enter hero-enter-2 relative min-w-0 scroll-mt-8 sm:pl-6"
            >
              <figure className="group relative overflow-hidden rounded-3xl border border-border bg-card">
                <div className="relative aspect-[1/1.1] overflow-hidden sm:aspect-[1.1/1] lg:aspect-[1/1.08]">
                  <EventSlideshow />
                  <div
                    aria-hidden
                    className="pointer-events-none absolute inset-0 bg-linear-to-t from-black/80 via-transparent to-black/5"
                  />
                </div>
                <figcaption className="pointer-events-none absolute right-5 bottom-16 left-5 text-white sm:right-7 sm:bottom-10 sm:left-[43%]">
                  <p className="mb-2 text-xs text-white/85">
                    From the previous event
                  </p>
                  <p className="max-w-[16ch] text-lg leading-snug font-medium sm:text-2xl">
                    Real conversations. New perspectives.
                  </p>
                </figcaption>
              </figure>
              <div className="mt-5 flex items-start gap-5">
                <div className="relative z-10 -mt-14 -ml-1 w-[38%] shrink-0 sm:-mt-28 sm:-ml-6 sm:w-[42%] md:-mt-36 lg:-mt-44">
                  <NextPhotoPreview />
                </div>
                <p className="min-w-0 flex-1 text-xs leading-5 text-muted-foreground">
                  A look back at the people and possibilities.
                </p>
              </div>
            </div>
          </EventGallery>
        </div>
        <Partnerships className="grid lg:hidden" />
      </section>
      <Collaboration />
      <section
        id="previous-fair"
        aria-labelledby="previous-heading"
        className="site-container scroll-mt-8 border-y border-border py-10 sm:py-12"
      >
        <div className="grid gap-8 sm:grid-cols-2 sm:items-center md:grid-cols-[1.25fr_1fr_1fr] md:gap-10">
          <div className="sm:col-span-2 md:col-span-1">
            <p className="text-sm text-primary">
              The previous Exposition event
            </p>
            <h2
              id="previous-heading"
              className="mt-3 font-display text-3xl leading-tight sm:text-4xl"
            >
              First conversations. New possibilities.
            </h2>
          </div>
          <div className="flex items-start gap-4 sm:border-l sm:border-border sm:pl-8">
            <UsersRound
              aria-hidden
              className="mt-2 size-6 shrink-0 text-primary"
              strokeWidth={1.5}
            />
            <div>
              <p className="text-4xl font-medium tracking-tight tabular-nums">
                300+
              </p>
              <p className="mt-2 text-sm text-muted-foreground">
                Student registrations
              </p>
            </div>
          </div>
          <div className="flex items-start gap-4 sm:border-l sm:border-border sm:pl-8">
            <MessagesSquare
              aria-hidden
              className="mt-2 size-6 shrink-0 text-primary"
              strokeWidth={1.5}
            />
            <div>
              <p className="text-4xl font-medium tracking-tight tabular-nums">
                400+
              </p>
              <p className="mt-2 text-sm text-muted-foreground">
                Interviews facilitated
              </p>
            </div>
          </div>
        </div>
        <p className="mt-7 max-w-3xl text-xs leading-6 text-muted-foreground">
          Figures and photographs reflect the previous event. Upcoming
          opportunities and participating employers will be announced
          separately.
        </p>
      </section>
      <section
        id="how-it-works"
        aria-labelledby="journey-heading"
        className="site-container scroll-mt-8 pt-14 sm:pt-20"
      >
        <Reveal>
          <div className="grid gap-5 lg:grid-cols-[1fr_1fr] lg:gap-16">
            <div>
              <p className="eyebrow">Your route to industry interviews</p>
              <h2
                id="journey-heading"
                className="mt-3 max-w-[20ch] font-display text-3xl leading-tight sm:text-4xl"
              >
                How pre-registration works.
              </h2>
            </div>
            <p className="max-w-lg self-end text-sm leading-7 text-muted-foreground sm:text-base">
              Introduce yourself to the organising team, choose the career paths
              that interest you and confirm your email. You can review
              everything before submitting.
            </p>
          </div>
          <ol className="mt-9 grid divide-y divide-border rounded-2xl border border-border bg-card px-6 md:grid-cols-3 md:divide-x md:divide-y-0 md:px-0">
            {[
              {
                icon: ClipboardList,
                title: "Introduce yourself",
                copy: "Add your contact details and academic background.",
              },
              {
                icon: Compass,
                title: "Choose your direction",
                copy: "Select career interests, opportunity types and your first preference.",
              },
              {
                icon: MailCheck,
                title: "Confirm your email",
                copy: "Save your registration reference and use the verification link in your email.",
              },
            ].map(({ icon: Icon, title, copy }, index) => (
              <li key={title} className="py-7 md:px-7 md:py-8">
                <div className="mb-5 flex items-center justify-between">
                  <span className="icon-well">
                    <Icon aria-hidden className="size-6" strokeWidth={1.5} />
                  </span>
                  <span className="font-mono text-xs text-muted-foreground">
                    0{index + 1}
                  </span>
                </div>
                <h3 className="text-base font-semibold">{title}</h3>
                <p className="mt-3 text-sm leading-7 text-muted-foreground">
                  {copy}
                </p>
              </li>
            ))}
          </ol>
        </Reveal>
      </section>
      <section
        aria-labelledby="closing-title"
        className="site-container py-14 sm:py-20"
      >
        <div className="grid gap-8 rounded-2xl border border-border bg-card px-6 py-9 sm:px-10 sm:py-12 lg:grid-cols-[1fr_auto] lg:items-center lg:gap-16">
          <div className="max-w-2xl">
            <h2
              id="closing-title"
              className="font-display text-3xl leading-tight sm:text-5xl"
            >
              Make room for your next opportunity.
            </h2>
            <p className="mt-4 max-w-[56ch] text-sm leading-7 text-muted-foreground">
              Tell the organising team about yourself and the opportunities you
              are looking for.
            </p>
          </div>
          <div className="flex flex-col items-start gap-3 max-sm:[&>a:first-child]:w-full">
            <RegistrationLink />
            <a
              href={site.mainWebsite}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm text-muted-foreground hover:text-primary max-sm:self-center"
            >
              Discover Exposition{" "}
              <ArrowUpRight aria-hidden className="size-4" />
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}

function Partnerships({ className }: { className: string }) {
  return (
    <div
      className={`mt-10 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-5 border-t border-border pt-6 ${className}`}
    >
      <div>
        <p className="text-xs text-muted-foreground">In collaboration with</p>
        <p className="mt-2 text-sm leading-6 font-medium">
          {site.collaborator}
        </p>
      </div>
      <div>
        <p className="text-xs text-muted-foreground">Organised by IMSSA</p>
        <p className="mt-2 text-sm leading-6 font-medium">{site.university}</p>
      </div>
    </div>
  );
}
