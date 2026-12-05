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
        <div className="flex w-full shrink-0 items-center justify-between gap-3 min-[380px]:gap-5 min-[540px]:w-auto min-[540px]:justify-start">
          <Brand />
          <div className="border-l border-border pl-3 min-[380px]:pl-5">
            <p className="mb-1.5 text-xs leading-4 text-muted-foreground">
              <span className="sm:hidden">In collaboration</span>
              <span className="hidden sm:inline">In collaboration with</span>
            </p>
            <a
              href="https://www.ieee.lk/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="IEEE Sri Lanka Section (opens in a new tab)"
              className="flex min-h-11 w-28 items-center rounded-lg border border-primary/40 bg-white px-2 py-1.5 transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring sm:w-32 sm:px-3"
            >
              <Image
                src="/images/brand/ieee-sri-lanka.png"
                alt="IEEE Sri Lanka Section"
                width={1001}
                height={400}
                sizes="(min-width: 640px) 102px, 94px"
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
          <div className="flex w-full flex-wrap items-center gap-2 min-[540px]:ml-auto min-[540px]:w-auto">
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
            <RegistrationLink
              compact
              className="w-full text-sm min-[540px]:w-auto"
            />
          </div>
        )}
      </nav>
    </header>
  );
}
