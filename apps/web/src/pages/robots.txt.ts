/**
 * robots.txt for all of l2api.dev: the landing, /docs and /explorer.
 *
 * Production: pages are crawlable. Crawlers stay out of /api/ (JSON is not
 * search content, and every crawled API URL is a function invocation), the
 * explorer's JSON artifacts, and its list views with a query string (search,
 * filters, pagination are rendered in the browser). One sitemap per app.
 * API clients don't read robots.txt.
 *
 * Previews: nothing is crawlable; the deployment also sends
 * `X-Robots-Tag: noindex` (scripts/build-site.mjs).
 */
import type { APIRoute } from "astro";

const PRODUCTION = [
  "User-Agent: *",
  "Allow: /",
  "Disallow: /api/",
  "Disallow: /explorer/search/",
  "Disallow: /explorer/data/",
  "Disallow: /explorer/*?",
  "",
  "Host: https://l2api.dev",
  "Sitemap: https://l2api.dev/sitemap.xml",
  "Sitemap: https://l2api.dev/docs/sitemap-index.xml",
  "Sitemap: https://l2api.dev/explorer/sitemap.xml",
];
const PREVIEW = ["User-Agent: *", "Disallow: /"];

export const GET: APIRoute = () =>
  new Response(`${(process.env.VERCEL_ENV === "production" ? PRODUCTION : PREVIEW).join("\n")}\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
