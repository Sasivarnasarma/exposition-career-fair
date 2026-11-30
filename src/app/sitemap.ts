import type { MetadataRoute } from "next";
import { canonicalOrigin, searchIndexingEnabled } from "@/config/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  if (!searchIndexingEnabled()) return [];
  return ["/", "/privacy"].map((path) => ({ url: canonicalOrigin + path }));
}
