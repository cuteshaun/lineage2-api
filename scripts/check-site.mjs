/**
 * Checks the assembled l2api.dev static tree (.vercel/output/static) as the
 * routing serves it (clean URLs from the overrides, other files by name).
 * Called by scripts/build-site.mjs; throws on any problem.
 *
 *   - Every root-relative or https://l2api.dev link and asset reference on a
 *     page resolves to a served file, with no redirect in between (no
 *     trailing slash, no .html). Links within the explorer are left to its
 *     own build check (apps/explorer/scripts/check-dist.mjs). Links into
 *     /api/ are returned for the function smoke test.
 *   - No page links to the retired docs. and explorer. subdomains.
 *   - Every page has a self-referencing canonical URL on l2api.dev.
 *   - Each app has its 404 page.
 *   - Every sitemap (and robots.txt Sitemap line) is served, and every URL
 *     in it is a served page.
 *   - The landing and the explorer's overview show their counts. The numbers
 *     are returned for the function smoke test, which compares them.
 */
import fs from "node:fs";
import path from "node:path";

const SITE = "https://l2api.dev";
const RETIRED = /^https?:\/\/(?:docs|explorer)\.l2api\.dev(?:[/?#:]|$)/;
export const SITEMAPS = ["/sitemap.xml", "/docs/sitemap-index.xml", "/explorer/sitemap.xml"];

const isStub = (html) => html.includes('http-equiv="refresh"');

/**
 * The pages with counts: how label and number stand in the HTML, and which
 * list of the API each label means. "Drops & Spoil" has no list (null): it is
 * the number of drop rows in the dataset.
 */
const COUNTS = [
  {
    file: "index.html",
    pattern: /<div[^>]*>\s*(?<shown>[\d.,]+)\s*<\/div>\s*<div[^>]*>\s*(?<label>[^<]+?)\s*<\/div>/g,
    lists: { Items: "items", NPCs: "npcs", Monsters: "monsters", "Drops &amp; Spoil": null, Quests: "quests", Locations: "locations" },
  },
  {
    file: "explorer/interlude.html",
    pattern: /<h2[^>]*>(?<label>[^<]+)<\/h2><span[^>]*>(?<shown>[\d.,]+)<\/span>/g,
    lists: {
      Items: "items",
      NPCs: "npcs",
      Monsters: "monsters",
      Quests: "quests",
      Classes: "classes",
      "Armor Sets": "armor-sets",
      Hennas: "hennas",
      Locations: "locations",
    },
  },
];

/** Every count as a visitor sees it. Throws if a page lacks one or has an unknown one. */
export function shownCounts(read) {
  return COUNTS.flatMap(({ file, pattern, lists }) => {
    const counts = [...read(file).matchAll(pattern)].map(({ groups: { label, shown } }) => ({ file, label, shown, list: lists[label] }));
    const labels = counts.map((c) => c.label).sort().join(", ");
    const expected = Object.keys(lists).sort().join(", ");
    if (labels !== expected) throw new Error(`site check: ${file} has counts for: ${labels || "nothing"}. Expected: ${expected}`);
    return counts;
  });
}

export function checkSite(staticDir, overrides, mounts, notFoundPages) {
  const is404 = (rel) => notFoundPages.includes(rel);
  const files = fs
    .readdirSync(staticDir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.relative(staticDir, path.join(e.parentPath, e.name)).split(path.sep).join("/"));

  /** Served URL path → file. */
  const served = new Map();
  for (const rel of files) served.set(overrides[rel] ? `/${overrides[rel].path}` : `/${rel}`, rel);
  served.delete("/index");
  served.set("/", "index.html");
  const urlOf = new Map([...served].map(([url, rel]) => [rel, url]));

  const read = (rel) => fs.readFileSync(path.join(staticDir, rel), "utf8");
  const baseOf = (url) => mounts.find((b) => url === b || url.startsWith(`${b}/`)) ?? "";
  const errors = [];
  const dead = new Map();
  const apiLinks = new Set();
  const pages = new Map(["", ...mounts].map((b) => [b, 0]));
  const stubs = new Set();
  let links = 0;

  for (const rel of files) {
    if (!rel.endsWith(".html")) continue;
    const html = read(rel);
    const page = urlOf.get(rel);
    const base = baseOf(page);
    if (isStub(html)) stubs.add(rel);
    else if (!is404(rel)) {
      pages.set(base, pages.get(base) + 1);
      const canonical = /<link rel="canonical" href="([^"]+)"/.exec(html)?.[1];
      const expected = page === "/" ? SITE : `${SITE}${page}`;
      if (canonical !== expected) errors.push(`${page}: canonical is ${canonical}, expected ${expected}`);
    }

    for (const [, attr, value] of html.matchAll(/\s(href|src|content)="([^"]*)"/g)) {
      if (RETIRED.test(value)) {
        errors.push(`${page}: links to a retired subdomain: ${value}`);
        continue;
      }
      let url = value;
      if (url === SITE || url.startsWith(`${SITE}/`)) url = url.slice(SITE.length) || "/";
      else if (attr === "content" || !url.startsWith("/") || url.startsWith("//")) continue;
      const [withQuery] = url.split("#");
      let target;
      try {
        target = decodeURI(withQuery.split("?")[0]);
      } catch {
        target = withQuery;
      }
      if (target === "/api" || target.startsWith("/api/")) {
        apiLinks.add(withQuery);
        continue;
      }
      if (base === "/explorer" && baseOf(target) === "/explorer") continue;
      // A 404 page's own canonical and og:url (it answers there, with a 404).
      if (is404(rel) && `/${rel}` === `${target}.html`) continue;
      links++;
      if (!served.has(target)) dead.set(target, [...(dead.get(target) ?? []), page]);
    }
  }
  for (const [target, from] of dead) errors.push(`broken link ${target} (${from.length}×, e.g. on ${from[0]})`);

  for (const b of ["", ...mounts]) if (!served.has(`${b}/404.html`)) errors.push(`missing ${b}/404.html`);

  // Sitemaps: the known ones, plus whatever robots.txt lists (production builds).
  const robots = served.has("/robots.txt") ? read("robots.txt") : "";
  const listed = [...robots.matchAll(/^Sitemap: (\S+)$/gm)].map((m) => m[1]);
  const queue = [...SITEMAPS.map((p) => `${SITE}${p}`), ...listed];
  const seen = new Set();
  let sitemapUrls = 0;
  while (queue.length) {
    const loc = queue.shift();
    if (seen.has(loc)) continue;
    seen.add(loc);
    const file = loc.startsWith(`${SITE}/`) ? served.get(loc.slice(SITE.length)) : undefined;
    if (!file) {
      errors.push(`sitemap ${loc} is not served`);
      continue;
    }
    for (const [, url] of read(file).matchAll(/<loc>([^<]+)<\/loc>/g)) {
      if (url.endsWith(".xml")) {
        queue.push(url);
        continue;
      }
      sitemapUrls++;
      const rel = url === SITE ? "index.html" : url.startsWith(`${SITE}/`) ? served.get(url.slice(SITE.length)) : undefined;
      if (!rel || !rel.endsWith(".html") || is404(rel) || stubs.has(rel)) errors.push(`${loc}: ${url} is not a page`);
    }
  }

  if (errors.length) {
    throw new Error(`site check: ${errors.length} problem(s):\n${errors.slice(0, 50).join("\n")}${errors.length > 50 ? "\n…" : ""}`);
  }
  return { apiLinks: [...apiLinks].sort(), links, sitemapUrls, pages, counts: shownCounts(read) };
}
