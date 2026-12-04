/**
 * The landing pages. Docs and the explorer have their own sitemaps; API
 * routes are excluded. A fixed lastmod keeps the output deterministic:
 * update it when page content changes.
 */
import type { APIRoute } from "astro";

const LAST_MODIFIED = "2026-06-10T00:00:00.000Z";
const PAGES = [
  { loc: "https://l2api.dev/", changefreq: "monthly", priority: "1" },
  { loc: "https://l2api.dev/about", changefreq: "yearly", priority: "0.6" },
];

export const GET: APIRoute = () => {
  const urls = PAGES.map(
    (p) => `<url>\n<loc>${p.loc}</loc>\n<lastmod>${LAST_MODIFIED}</lastmod>\n<changefreq>${p.changefreq}</changefreq>\n<priority>${p.priority}</priority>\n</url>`
  ).join("\n");
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
    { headers: { "Content-Type": "application/xml" } }
  );
};
