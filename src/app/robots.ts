import type { MetadataRoute } from "next";
import { canonicalOrigin, searchIndexingEnabled } from "@/config/seo";

export default function robots(): MetadataRoute.Robots {
  if (!searchIndexingEnabled())
    return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/admin", "/registration/"],
    },
    sitemap: canonicalOrigin + "/sitemap.xml",
  };
}
