/**
 * Production: the landing is indexable; crawlers stay out of /api/ (JSON is
 * not search content, and every crawled API URL is a function invocation).
 * API clients don't read robots.txt. Previews: nothing is crawlable; the
 * deployment also sends `X-Robots-Tag: noindex` (scripts/build-site.mjs).
 */
import type { APIRoute } from "astro";

const PRODUCTION = ["User-Agent: *", "Allow: /", "Disallow: /api/", "", "Host: https://l2api.dev", "Sitemap: https://l2api.dev/sitemap.xml"];
const PREVIEW = ["User-Agent: *", "Disallow: /"];

export const GET: APIRoute = () =>
  new Response(`${(process.env.VERCEL_ENV === "production" ? PRODUCTION : PREVIEW).join("\n")}\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
