/**
 * Production: pages are crawlable; list views with a query string (search,
 * filters, pagination) are rendered in the browser and stay out, as do the
 * JSON artifacts and the old /api/ path. Previews: nothing.
 */
import type { APIRoute } from "astro";

export const GET: APIRoute = () => {
  const body =
    process.env.VERCEL_ENV === "production"
      ? ["User-agent: *", "Allow: /", "Disallow: /api/", "Disallow: /search/", "Disallow: /data/", "Disallow: /*?"]
      : ["User-agent: *", "Disallow: /"];
  return new Response(`${body.join("\n")}\n`, { headers: { "Content-Type": "text/plain" } });
};
