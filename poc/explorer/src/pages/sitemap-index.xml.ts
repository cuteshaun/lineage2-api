import type { APIRoute } from "astro";

export const GET: APIRoute = ({ site }) => {
  const loc = `${new URL(import.meta.env.BASE_URL.replace(/\/$/, ""), site).href}/sitemap-0.xml`;
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>${loc}</loc></sitemap></sitemapindex>\n`,
    { headers: { "Content-Type": "application/xml" } }
  );
};
