import { site } from "@/config/site";
import Image from "next/image";
import { BrandLink } from "./brand-link";

export function Brand() {
  return (
    <BrandLink>
      <Image
        src="/images/brand/exposition-issue-22.svg"
        width={178}
        height={39}
        alt="Exposition Issue 22"
        priority
        className="h-auto w-32 sm:w-44"
      />
      <span
        aria-hidden="true"
        className="text-[11px] font-medium tracking-wide text-muted-foreground"
      >
        Industrial Week {site.year}
      </span>
    </BrandLink>
  );
}
