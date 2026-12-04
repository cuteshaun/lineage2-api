/**
 * Every canonical explorer page (no redirect stubs, no query-string views).
 * About 14k URLs: one file, below the 50,000-URL sitemap limit.
 */
import type { APIRoute } from "astro";
import { CHRONICLE, classRows, hennaRows, itemPageIds, monsterRows, nonMonsterNpcRows, questRows, shopNpcIds } from "@/lib/site";
import { href } from "@/lib/href";

export const GET: APIRoute = ({ site }) => {
  const c = `/${CHRONICLE}`;
  const paths = [
    c,
    ...["items", "npcs", "monsters", "quests", "classes", "armor-sets", "hennas", "locations"].map((s) => `${c}/${s}`),
    ...itemPageIds.map((id) => `${c}/items/${id}`),
    ...monsterRows.map((m) => `${c}/monsters/${m.id}`),
    ...nonMonsterNpcRows.map((n) => `${c}/npcs/${n.id}`),
    ...shopNpcIds.map((id) => `${c}/npcs/${id}/shop`),
    ...questRows.map((q) => `${c}/quests/${q.id}`),
    ...classRows.map((cl) => `${c}/classes/${cl.id}`),
    ...hennaRows.map((h) => `${c}/hennas/${h.symbolId}`),
    ...classRows.map((cl) => `${c}/hennas/class/${cl.id}`),
  ];
  const urls = paths.map((p) => `<url><loc>${new URL(href(p), site).href}</loc></url>`).join("\n");
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
    { headers: { "Content-Type": "application/xml" } }
  );
};
