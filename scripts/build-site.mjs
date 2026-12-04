#!/usr/bin/env node
/**
 * Assembles the l2api.dev deployment as Build Output API v3
 * (https://vercel.com/docs/build-output-api), which Vercel deploys as-is:
 *
 *   .vercel/output/
 *     static/              landing (apps/web/dist) and game icons (public/icons)
 *     functions/api.func/  the API: one bundle (apps/api/dist/vercel.mjs)
 *                          plus the dataset it reads at runtime
 *     config.json          routing: clean URLs, no trailing slash, cache
 *                          headers, the /api rewrite, the 404 page
 *
 * Runs after the landing and the API bundle are built: `pnpm build:site`.
 * Routes are compiled by @vercel/routing-utils, the code `vercel build`
 * uses for vercel.json rules. Finally the assembled function is started
 * from its own directory, as on the platform, and must answer correctly.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { getTransformedRoutes } from "@vercel/routing-utils";

const repo = fileURLToPath(new URL("..", import.meta.url));
const IMMUTABLE = "public, max-age=31536000, immutable";
// Game icons keep stable names: one day in the browser, a week of
// stale-while-revalidate, never `immutable`.
const ICON_CACHE_CONTROL = "public, max-age=86400, stale-while-revalidate=604800";

/** Routes for config.json. Previews also get `X-Robots-Tag: noindex`. */
export function siteRoutes({ production }) {
  const { routes, error } = getTransformedRoutes({
    cleanUrls: true,
    trailingSlash: false,
    headers: [
      { source: "/_astro/(.*)", headers: [{ key: "Cache-Control", value: IMMUTABLE }] },
      { source: "/icons/(.*)", headers: [{ key: "Cache-Control", value: ICON_CACHE_CONTROL }] },
      ...(production ? [] : [{ source: "/(.*)", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }] }]),
    ],
    // One function serves /api and every /api/* path (apps/api/src/vercel.ts).
    rewrites: [{ source: "/api/:__l2path*", destination: "/api" }],
  });
  if (error) throw new Error(`routing: ${error.message}`);
  // After a filesystem miss: unknown API paths are the function's business
  // (JSON 404); every other path gets the 404 page with a 404 status, served
  // by its file name (Astro's Vercel adapter routes its 404 page the same way).
  return [...routes, { src: "^/api(/.*)?$", status: 404 }, { src: "^/.*$", dest: "/404.html", status: 404 }];
}

/**
 * cleanUrls: every page.html is served at /page. 404.html keeps its name:
 * the 404 route serves it as a file, and Vercel's own not-found fallback
 * looks for /404.html too (renamed to /404, unknown paths got Vercel's
 * plain-text NOT_FOUND).
 */
export function cleanUrlOverrides(htmlFiles) {
  const overrides = {};
  for (const rel of htmlFiles) {
    if (rel === "404.html") continue;
    overrides[rel] = { path: rel.slice(0, -".html".length) };
  }
  return overrides;
}

/** The function's own checks, run with its directory as the working directory. */
const SMOKE_TEST = `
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
if (failed.length) { console.error("function smoke test failed: " + failed.join(", ")); process.exit(1); }
console.log("function smoke test: " + checks.length + " checks OK");
`;

function need(rel) {
  const p = path.join(repo, rel);
  if (!fs.existsSync(p)) throw new Error(`missing ${rel}: run \`pnpm build:site\``);
  return p;
}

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
  fs.cpSync(need("apps/web/dist"), staticDir, { recursive: true });
  fs.cpSync(need("public/icons"), path.join(staticDir, "icons"), { recursive: true });

  // The function. The dataset sits next to the bundle: at runtime the
  // function's directory is the working directory, so @l2api/core finds
  // `data/generated/<chronicle>` exactly as it does in the repository.
  const fn = path.join(out, "functions/api.func");
  fs.mkdirSync(fn, { recursive: true });
  fs.copyFileSync(need("apps/api/dist/vercel.mjs"), path.join(fn, "index.mjs"));
  fs.cpSync(need("data/generated"), path.join(fn, "data/generated"), { recursive: true });
  fs.writeFileSync(
    path.join(fn, ".vc-config.json"),
    `${JSON.stringify({ runtime: "nodejs24.x", handler: "index.mjs", launcherType: "Nodejs", shouldAddHelpers: false, maxDuration: 10 }, null, 2)}\n`
  );

  const htmlFiles = fs
    .readdirSync(staticDir, { recursive: true })
    .filter((f) => f.endsWith(".html"))
    .map((f) => f.split(path.sep).join("/"));
  const overrides = cleanUrlOverrides(htmlFiles);
  const routes = siteRoutes({ production: process.env.VERCEL_ENV === "production" });
  fs.writeFileSync(path.join(out, "config.json"), `${JSON.stringify({ version: 3, routes, overrides }, null, 2)}\n`);

  execFileSync(process.execPath, ["--input-type=module", "-e", SMOKE_TEST], { cwd: fn, stdio: "inherit" });

  console.log(
    [
      `site: .vercel/output (${process.env.VERCEL_ENV ?? "local"} build)`,
      `  static:   ${sizeOf(staticDir)}`,
      `  function: ${sizeOf(fn)}`,
      `  routes:   ${routes.length}, clean-URL overrides: ${Object.keys(overrides).length}`,
    ].join("\n")
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
