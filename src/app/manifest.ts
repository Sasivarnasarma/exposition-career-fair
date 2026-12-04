import type { MetadataRoute } from "next";
import { site } from "@/config/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${site.name} ${site.year}`,
    short_name: "Industrial Week",
    description:
      "Meet employers and take part in industry interviews at Industrial Week 2027, organised by Exposition IMSSA.",
    start_url: "/",
    scope: "/",
    display: "browser",
    lang: "en",
    background_color: "#0c0c0c",
    theme_color: "#0c0c0c",
    icons: [
      {
        src: "/images/brand/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/images/brand/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}
