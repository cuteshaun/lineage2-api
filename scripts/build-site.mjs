#!/usr/bin/env node
/**
 * Assembles all of l2api.dev as one Build Output API v3 deployment
 * (https://vercel.com/docs/build-output-api), which Vercel deploys as-is:
 *
 *   .vercel/output/
 *     static/              landing (apps/web/dist)
 *       docs/              docs (apps/docs/dist, built with base /docs)
 *       explorer/          explorer (apps/explorer/dist, built with base /explorer)
 *       icons/             game icons (public/icons): one set for the API,
 *                          the landing and the explorer
 *     functions/api.func/  the API: one bundle (apps/api/dist/vercel.mjs)
 *                          plus the dataset it reads at runtime
 *     config.json          routing: redirects from the retired docs. and
 *                          explorer. subdomains, clean URLs, no trailing
 *                          slash, cache headers, the explorer's redirects,
 *                          the /api rewrite, each app's 404 page
 *
 * Runs after the four apps are built: `pnpm build:site`. Routes are compiled
 * by @vercel/routing-utils, the code `vercel build` uses for vercel.json
 * rules. Then the static tree is checked as the routing serves it
 * (scripts/check-site.mjs), and the assembled function is started from its
 * own directory, as on the platform, and must answer correctly, including
 * for every API URL the pages link to and every count they show.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { getTransformedRoutes } from "@vercel/routing-utils";
import { checkSite } from "./check-site.mjs";

const repo = fileURLToPath(new URL("..", import.meta.url));
const SITE = "https://l2api.dev";
const IMMUTABLE = "public, max-age=31536000, immutable";
// Game icons keep stable names: one day in the browser, a week of
// stale-while-revalidate, never `immutable`.
const ICON_CACHE_CONTROL = "public, max-age=86400, stale-while-revalidate=604800";

/** Apps served under a path; each is built with that path as its Astro `base`. */
const MOUNTS = [
  { base: "/docs", dist: "apps/docs/dist" },
  { base: "/explorer", dist: "apps/explorer/dist" },
];
/** Each app's 404 page (not explorer/interlude/items/404.html: item 404 is a page). */
export const NOT_FOUND_PAGES = ["404.html", ...MOUNTS.map(({ base }) => `${base.slice(1)}/404.html`)];

function legacyHost(name, rules) {
  return rules.map(([src, location]) => ({
    src,
    has: [{ type: "host", value: `${name}\\.l2api\\.dev` }],
    headers: { Location: location },
    status: 308,
  }));
}

/**
 * The subdomains the docs and the explorer used to be served from. Both
 * domains belong to this project: every old URL answers with one permanent
 * redirect to its l2api.dev address; Vercel keeps the query string. Old docs
 * URLs end with a slash (/endpoints/), the new ones don't. Keep these rules
 * indefinitely (AGENTS.md).
 */
export const LEGACY_HOST_ROUTES = [
  ...legacyHost("explorer", [
    // The old Next.js explorer also answered for the API and the game icons.
    ["^/api(/.*)?$", `${SITE}/api$1`],
    ["^/icons(/.*)?$", `${SITE}/icons$1`],
    ["^/?$", `${SITE}/explorer`],
    ["^/(.+?)/?$", `${SITE}/explorer/$1`],
  ]),
  ...legacyHost("docs", [
    ["^/?$", `${SITE}/docs`],
    ["^/(.+?)/?$", `${SITE}/docs/$1`],
  ]),
];

/**
 * The project's own production alias, lineage2-api.vercel.app, serves the
 * same site as l2api.dev. Its pages redirect permanently to l2api.dev so
 * only one host gets indexed; /api stays served there, so no API client
 * that uses this host changes behaviour.
 */
export const VERCEL_APP_ROUTES = [
  {
    src: "^/(?!api(?:/|$))(.*)$",
    has: [{ type: "host", value: "lineage2-api\\.vercel\\.app" }],
    headers: { Location: `${SITE}/$1` },
    status: 308,
  },
];

/** The explorer's own rules (apps/explorer/routes.json), moved under its base. */
function explorerRules(base) {
  const rules = JSON.parse(fs.readFileSync(path.join(repo, "apps/explorer/routes.json"), "utf8"));
  const at = (p) => (p === "/" ? base : `${base}${p}`);
  return {
    redirects: rules.redirects.map((r) => ({ ...r, source: at(r.source), destination: at(r.destination) })),
    headers: rules.headers.map((h) => ({ ...h, source: at(h.source) })),
  };
}

/** Rules in vercel.json syntax, compiled to routes. */
function compile(rules) {
  const { routes, error } = getTransformedRoutes(rules);
  if (error) throw new Error(`routing: ${error.message}`);
  return routes;
}

/**
 * Routes for config.json. On a preview, pages, files, API answers and 404s
 * also get `X-Robots-Tag: noindex`. Redirects do not: they come first and end
 * the routing.
 */
export function siteRoutes({ production }) {
  const explorer = explorerRules("/explorer");
  return [
    // Before anything else, so an old URL needs only one redirect.
    ...LEGACY_HOST_ROUTES,
    ...VERCEL_APP_ROUTES,
    ...compile({
      cleanUrls: true,
      trailingSlash: false,
      redirects: explorer.redirects,
      headers: production ? [] : [{ source: "/(.*)", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }] }],
      // One function serves /api and every /api/* path (apps/api/src/vercel.ts).
      rewrites: [{ source: "/api/:__l2path*", destination: "/api" }],
    }),
    // After a filesystem miss: unknown API paths are the function's business
    // (JSON 404); any other path gets its app's 404 page with a 404 status,
    // served by its file name (Astro's Vercel adapter routes 404 pages the
    // same way).
    { src: "^/api(/.*)?$", status: 404 },
    ...MOUNTS.map(({ base }) => ({ src: `^${base}(?:/.*)?$`, dest: `${base}/404.html`, status: 404 })),
    { src: "^/.*$", dest: "/404.html", status: 404 },
    // After a file was found, never for a missing one: its 404 would stay in
    // browsers for as long as the file itself (docs/deployment.md).
    { handle: "hit" },
    ...compile({
      headers: [
        { source: "/_astro/(.*)", headers: [{ key: "Cache-Control", value: IMMUTABLE }] },
        { source: "/docs/_astro/(.*)", headers: [{ key: "Cache-Control", value: IMMUTABLE }] },
        ...explorer.headers,
        { source: "/icons/(.*)", headers: [{ key: "Cache-Control", value: ICON_CACHE_CONTROL }] },
      ],
    }),
  ];
}

/**
 * cleanUrls: every page.html is served at /page, and a nested index.html at
 * its directory (/docs, /docs/endpoints). Each app's 404 page keeps its
 * name: the 404 routes serve them as files, and Vercel's own not-found
 * fallback looks for /404.html too (renamed to /404, unknown paths got
 * Vercel's plain-text NOT_FOUND).
 */
export function cleanUrlOverrides(htmlFiles) {
  const overrides = {};
  for (const rel of htmlFiles) {
    if (NOT_FOUND_PAGES.includes(rel)) continue;
    const page = rel.slice(0, -".html".length);
    overrides[rel] = { path: page.endsWith("/index") ? page.slice(0, -"/index".length) : page };
  }
  return overrides;
}

/**
 * The function's own checks, run with its directory as the working directory.
 * L2_API_LINKS lists the API URLs the pages link to; each must answer 200.
 * L2_SHOWN_COUNTS has the counts on the pages (shownCounts); each must equal
 * the total of its public list or, without a list, the raw number of drop rows.
 */
const SMOKE_TEST = `
import fs from "node:fs";
const { handle } = await import("./index.mjs");
const get = async (url) => {
  const res = await handle(new Request("http://localhost" + url));
  return { status: res.status, body: await res.json() };
};
const checks = [
  ["item", "/api/interlude/items/57", (r) => r.status === 200 && r.body.data.id === 57],
  ["rewritten URL", "/api?__l2path=interlude/items/57", (r) => r.status === 200 && r.body.data.id === 57],
  ["quest log (questname.json)", "/api/interlude/quests/1", (r) => r.body.data.clientJournalEntries?.length > 0],
  ["regions (regions.json)", "/api/interlude/regions", (r) => r.body.data.length > 0],
  ["locations (huntingzones.json)", "/api/interlude/locations", (r) => r.body.data.length > 0],
  ["henna display (hennas.json)", "/api/interlude/hennas/1", (r) => r.body.data.displayName != null],
  ["unknown path", "/api/nope", (r) => r.status === 404 && r.body.error === "Not found"],
];
const failed = [];
for (const [name, url, ok] of checks) if (!ok(await get(url))) failed.push(name);
const links = JSON.parse(process.env.L2_API_LINKS ?? "[]");
for (const url of links) if ((await get(url)).status !== 200) failed.push("linked " + url);
const drops = JSON.parse(fs.readFileSync("data/generated/interlude/drops.json", "utf8"));
const dropRows = drops.flatMap((npc) => npc.categories.flatMap((category) => category.drops)).length;
const counts = JSON.parse(process.env.L2_SHOWN_COUNTS);
for (const { file, label, shown, list } of counts) {
  const total = list ? (await get("/api/interlude/" + list + "?limit=1")).body.meta.total : dropRows;
  const expected = total.toLocaleString("en-US");
  if (shown !== expected) failed.push(file + " shows " + shown + " " + label + " instead of " + expected);
}
if (failed.length) { console.error("function smoke test failed: " + failed.join(", ")); process.exit(1); }
console.log("function smoke test: " + checks.length + " checks OK, " + links.length + " linked API URLs answer 200, " + counts.length + " shown counts are right");
`;

function need(rel) {
  const p = path.join(repo, rel);
  if (!fs.existsSync(p)) throw new Error(`missing ${rel}: run \`pnpm build:site\``);
  return p;
}

// Local builds on macOS leave .DS_Store files in public/ directories.
const copy = (from, to) => fs.cpSync(from, to, { recursive: true, filter: (src) => path.basename(src) !== ".DS_Store" });

function sizeOf(dir) {
  let files = 0;
  let bytes = 0;
  for (const e of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (e.isFile()) {
      files++;
      bytes += fs.statSync(path.join(e.parentPath, e.name)).size;
    }
  }
  return `${files} files, ${(bytes / 1048576).toFixed(1)} MB`;
}

function main() {
  const out = path.join(repo, ".vercel/output");
  fs.rmSync(out, { recursive: true, force: true });

  // Static files: served by the CDN, never by the function.
  const staticDir = path.join(out, "static");
  copy(need("apps/web/dist"), staticDir);
  for (const { base, dist } of MOUNTS) copy(need(dist), path.join(staticDir, base));
  copy(need("public/icons"), path.join(staticDir, "icons"));

  // The function. The dataset sits next to the bundle: at runtime the
  // function's directory is the working directory, so @l2api/core finds
  // `data/generated/<chronicle>` exactly as it does in the repository.
  const fn = path.join(out, "functions/api.func");
  fs.mkdirSync(fn, { recursive: true });
  fs.copyFileSync(need("apps/api/dist/vercel.mjs"), path.join(fn, "index.mjs"));
  fs.cpSync(need("data/generated"), path.join(fn, "data/generated"), { recursive: true });
  // The function runs on the Node.js version pinned for everything else.
  const { engines } = JSON.parse(fs.readFileSync(need("package.json"), "utf8"));
  fs.writeFileSync(
    path.join(fn, ".vc-config.json"),
    `${JSON.stringify({ runtime: `nodejs${engines.node}`, handler: "index.mjs", launcherType: "Nodejs", shouldAddHelpers: false, maxDuration: 10 }, null, 2)}\n`
  );

  const htmlFiles = fs
    .readdirSync(staticDir, { recursive: true })
    .filter((f) => f.endsWith(".html"))
    .map((f) => f.split(path.sep).join("/"));
  const overrides = cleanUrlOverrides(htmlFiles);
  const routes = siteRoutes({ production: process.env.VERCEL_ENV === "production" });
  fs.writeFileSync(path.join(out, "config.json"), `${JSON.stringify({ version: 3, routes, overrides }, null, 2)}\n`);

  const site = checkSite(staticDir, overrides, MOUNTS.map((m) => m.base), NOT_FOUND_PAGES);
  execFileSync(process.execPath, ["--input-type=module", "-e", SMOKE_TEST], {
    cwd: fn,
    stdio: "inherit",
    env: { ...process.env, L2_API_LINKS: JSON.stringify(site.apiLinks), L2_SHOWN_COUNTS: JSON.stringify(site.counts) },
  });

  console.log(
    [
      `site: .vercel/output (${process.env.VERCEL_ENV ?? "local"} build)`,
      `  static:   ${sizeOf(staticDir)}`,
      ...["", ...MOUNTS.map((m) => m.base)].map((b) => `    ${(b || "/").padEnd(10)}${site.pages.get(b)} pages`),
      `  function: ${sizeOf(fn)}`,
      `  routes:   ${routes.length}, clean-URL overrides: ${Object.keys(overrides).length}`,
      `  checked:  ${site.links} links and assets, ${site.sitemapUrls} sitemap URLs`,
      // Vercel chooses these versions, so its log has to show them (docs/deployment.md).
      `  built by: ${process.env.npm_config_user_agent ?? `node ${process.version}`}`,
    ].join("\n")
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
