import type { MetadataRoute } from "next";

// Crawler directives for the explorer.
//
// Without this file `/robots.txt` matched the `[chronicle]` segment and
// every crawler request rendered an ISR 404 page.
//
// Production: entity pages stay crawlable. Excluded are the explorer's
// internal `/api/` copy and every URL with a query string (list filters,
// search, pagination offsets, `?symbolId=` / `?classId=` views): those pages
// are rendered per request and are already `noindex`. `/_next/` stays
// allowed (longest match wins) so crawlers can load page resources.
//
// No sitemap yet: entity pages are still generated on demand, and a sitemap
// would invite a crawl of ~14k function-rendered pages. It ships with the
// static explorer.
export default function robots(): MetadataRoute.Robots {
  if (process.env.VERCEL_ENV !== "production") {
    return {
      rules: {
        userAgent: "*",
        disallow: "/",
      },
    };
  }

  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/_next/"],
      disallow: ["/api/", "/*?"],
    },
  };
}
