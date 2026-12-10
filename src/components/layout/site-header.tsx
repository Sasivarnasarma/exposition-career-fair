"use client";

import Link from "next/link";
import Image from "next/image";
import { useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { Brand } from "@/components/layout/brand";
import { buttonVariants } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { site } from "@/config/site";
import { RegistrationLink } from "@/components/landing/registration-link";

const subscribeToMount = () => () => {};
const clientMounted = () => true;
const serverMounted = () => false;

export function SiteHeader() {
  const pathname = usePathname();
  // Keep the shared prerendered header stable until the client route is known.
  const mounted = useSyncExternalStore(
    subscribeToMount,
    clientMounted,
    serverMounted,
  );
  const compact =
    mounted &&
    (pathname.startsWith(routes.register) ||
      pathname.startsWith("/registration") ||
      pathname === "/verify-email" ||
      pathname === "/privacy");
  return (
    <header id="site-top" className="site-container">
      <nav
        aria-label="Main navigation"
        className="grid min-h-24 grid-cols-1 items-center gap-4 border-b border-border py-5 min-[540px]:flex min-[540px]:flex-wrap min-[540px]:justify-between min-[540px]:gap-3 sm:py-6"
      >
        <div className="grid w-full grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-center gap-3 min-[540px]:flex min-[540px]:w-auto min-[540px]:gap-4 sm:gap-5">
          <Brand />
          <div className="min-w-0 min-[540px]:border-l min-[540px]:border-border min-[540px]:pl-4 sm:pl-5">
            <p className="mb-1.5 text-xs leading-4 text-muted-foreground">
              In collaboration with
            </p>
            <a
              href="https://www.ieee.lk/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="IEEE Sri Lanka Section (opens in a new tab)"
              className="flex min-h-11 w-full max-w-64 items-center rounded-lg border border-primary/85 bg-white px-2 py-2 hover:border-primary hover:shadow-md hover:shadow-primary/25 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring motion-safe:transition motion-safe:duration-200 motion-safe:hover:-translate-y-0.5 min-[540px]:w-52 min-[540px]:px-3 lg:w-64"
            >
              <Image
                src="/images/brand/ieee-sri-lanka-primary.png"
                alt=""
                width={3703}
                height={556}
                sizes="(min-width: 1024px) 230px, (min-width: 540px) 182px, (min-width: 480px) 238px, calc(60vw - 49px)"
                loading="eager"
                className="h-auto w-full"
              />
            </a>
          </div>
        </div>
        {compact ? (
          <Link
            href={routes.home}
            className={buttonVariants({
              variant: "ghost",
              size: "sm",
              className:
                "w-full border border-border text-sm min-[540px]:ml-auto min-[540px]:w-auto min-[540px]:border-transparent",
            })}
          >
            <ArrowLeft aria-hidden="true" />
            Industrial Week
          </Link>
        ) : (
          <div className="hidden flex-wrap items-center gap-2 min-[540px]:ml-auto min-[540px]:flex">
            <div className="hidden items-center gap-5 xl:flex">
              <Link
                href="/#how-it-works"
                className="inline-flex min-h-11 items-center rounded-lg text-sm text-muted-foreground hover:text-primary"
              >
                How it works
              </Link>
              <Link
                href="/#previous-fair"
                className="inline-flex min-h-11 items-center rounded-lg text-sm text-muted-foreground hover:text-primary"
              >
                Previous event
              </Link>
            </div>
            <a
              href={site.mainWebsite}
              className={buttonVariants({
                variant: "ghost",
                size: "sm",
                className: "hidden md:inline-flex",
              })}
            >
              Visit Exposition
              <ArrowUpRight aria-hidden="true" />
            </a>
            <RegistrationLink compact className="text-sm" />
          </div>
        )}
      </nav>
    </header>
  );
}
