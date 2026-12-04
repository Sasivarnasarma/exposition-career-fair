"use client";

import Link from "next/link";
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
        className="flex min-h-24 flex-wrap items-center justify-between gap-3 border-b border-border py-5 sm:py-6"
      >
        <Brand />
        {compact ? (
          <Link
            href={routes.home}
            className={buttonVariants({
              variant: "ghost",
              size: "sm",
              className: "max-[380px]:px-2 max-[380px]:text-xs",
            })}
          >
            <ArrowLeft aria-hidden="true" />
            Industrial Week
          </Link>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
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
                className: "hidden sm:inline-flex",
              })}
            >
              Visit Exposition
              <ArrowUpRight aria-hidden="true" />
            </a>
            <RegistrationLink
              compact
              className="max-[380px]:px-3 max-[380px]:text-xs"
            />
          </div>
        )}
      </nav>
    </header>
  );
}
