import type { Metadata } from "next";
import { site } from "./site";

export const canonicalOrigin = "https://industrialweek.exposition.lk";
export const siteDescription = `Meet employers and take part in industry interviews at Industrial Week ${site.year}, organised by IMSSA at the University of Kelaniya in collaboration with IEEE Sri Lanka.`;
export const socialImage = {
  url: "/images/brand/industrial-week-social.png",
  width: 1200,
  height: 630,
  alt: `Industrial Week ${site.year}, Issue 22 — meet employers and take part in industry interviews`,
};

export function searchIndexingEnabled(
  source: Record<string, string | undefined> = process.env,
) {
  return (
    source.NODE_ENV === "production" &&
    (!source.VERCEL_ENV || source.VERCEL_ENV === "production")
  );
}

export function publicPageMetadata(
  path: string,
  title: string,
  description: string,
): Metadata {
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      locale: "en_LK",
      siteName: site.name,
      title,
      description,
      url: path,
      images: [socialImage],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [socialImage.url],
    },
  };
}

export const websiteStructuredData = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${canonicalOrigin}/#website`,
  url: canonicalOrigin + "/",
  name: site.name,
  description: siteDescription,
  inLanguage: "en",
};
