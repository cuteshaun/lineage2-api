/** Explorer sitemap: canonical pages only (no redirect stubs, no query views). */
import type { APIRoute } from "astro";
import { pages, CHRONICLE } from "../lib/build-data";

export const GET: APIRoute = ({ site }) => {
  const base = `${new URL(import.meta.env.BASE_URL.replace(/\/$/, ""), site).href}/${CHRONICLE}`;
  const paths = [
    "", "/items", "/npcs", "/monsters", "/quests", "/classes", "/armor-sets", "/locations", "/hennas",
    ...pages.items.map((id) => `/items/${id}`),
    ...pages.monsters.map((id) => `/monsters/${id}`),
    ...pages.npcs.map((id) => `/npcs/${id}`),
    ...pages.shops.map((id) => `/npcs/${id}/shop`),
    ...pages.quests.map((id) => `/quests/${id}`),
    ...pages.classes.map((id) => `/classes/${id}`),
  ];
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map((p) => `<url><loc>${base}${p}</loc></url>`).join("\n")}\n</urlset>\n`;
  return new Response(body, { headers: { "Content-Type": "application/xml" } });
};
