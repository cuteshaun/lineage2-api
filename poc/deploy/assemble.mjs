// Assembles the single-domain deployment (option D) from independently built
// apps. Each app keeps its own build and output directory; this script only
// copies outputs into one tree and writes the platform config:
//
//   out/public/            static root (served by the CDN, no function)
//     index.html …         landing (PoC placeholder)
//     docs/ …              apps/docs built with base /docs
//     explorer/ …          poc/explorer built with base /explorer
//     icons/ …             public game icons (shared by API and explorer)
//   out/api/index.mjs      the Hono API, bundled (one function for /api/*)
//   out/data/generated/    dataset read by the function (includeFiles)
//   out/vercel.json        routing, headers, redirects
//
//   node poc/deploy/assemble.mjs
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../..");
const out = path.join(here, "out");
const pub = path.join(out, "public");

const need = (p, hint) => {
  if (!fs.existsSync(p)) throw new Error(`missing ${path.relative(repo, p)} — ${hint}`);
  return p;
};

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(pub, { recursive: true });

// Static apps (built separately, copied as-is).
fs.cpSync(need(path.join(repo, "poc/explorer/dist"), "build poc/explorer first"), path.join(pub, "explorer"), { recursive: true });
fs.cpSync(need(path.join(repo, "poc/docs-base/dist"), "build docs with poc/docs-base first"), path.join(pub, "docs"), { recursive: true });
fs.cpSync(path.join(repo, "public/icons"), path.join(pub, "icons"), { recursive: true });
fs.copyFileSync(path.join(repo, "public/favicon.ico"), path.join(pub, "favicon.ico"));

// Landing placeholder (the Astro landing is Phase 4).
fs.writeFileSync(
  path.join(pub, "index.html"),
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Lineage 2 API</title>
<link rel="canonical" href="https://l2api.dev/"></head><body>
<h1>Lineage 2 Interlude data as clean JSON</h1>
<p><a href="/docs">Documentation</a> · <a href="/explorer/interlude">Explorer</a> · <a href="/api/openapi.json">OpenAPI</a></p>
</body></html>\n`
);
fs.writeFileSync(
  path.join(pub, "404.html"),
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Not found — Lineage 2 API</title><meta name="robots" content="noindex"></head>
<body><h1>Page not found</h1><p><a href="/">Lineage 2 API</a> · <a href="/explorer/interlude">Explorer</a> · <a href="/docs">Docs</a></p></body></html>\n`
);

// One robots.txt for the whole domain; sitemap indexes cannot nest, so each
// app's index is listed here.
fs.writeFileSync(
  path.join(pub, "robots.txt"),
  [
    "User-agent: *",
    "Allow: /",
    "Disallow: /api/",
    "Disallow: /explorer/*?",
    "",
    "Sitemap: https://l2api.dev/docs/sitemap-index.xml",
    "Sitemap: https://l2api.dev/explorer/sitemap-index.xml",
    "",
  ].join("\n")
);

// API function + dataset.
fs.mkdirSync(path.join(out, "api"), { recursive: true });
execFileSync("node", [path.join(repo, "poc/api/scripts/bundle.mjs"), path.join(out, "api/index.mjs")], { stdio: "inherit" });
fs.cpSync(path.join(repo, "data/generated"), path.join(out, "data/generated"), { recursive: true });

const IMMUTABLE = "public, max-age=31536000, immutable";
const vercelJson = {
  $schema: "https://openapi.vercel.sh/vercel.json",
  framework: null,
  buildCommand: "",
  installCommand: "",
  outputDirectory: "public",
  cleanUrls: true,
  trailingSlash: false,
  functions: {
    "api/index.mjs": { includeFiles: "data/generated/**", maxDuration: 10 },
  },
  // One function serves every API route; Hono routes on the original path.
  rewrites: [{ source: "/api/:path*", destination: "/api" }],
  redirects: [
    // Legacy subdomains → paths (query string is preserved by the platform).
    { source: "/", has: [{ type: "host", value: "explorer\\.l2api\\.dev" }], destination: "https://l2api.dev/explorer/interlude", permanent: true },
    { source: "/:path*", has: [{ type: "host", value: "explorer\\.l2api\\.dev" }], destination: "https://l2api.dev/explorer/:path*", permanent: true },
    { source: "/", has: [{ type: "host", value: "docs\\.l2api\\.dev" }], destination: "https://l2api.dev/docs", permanent: true },
    { source: "/:path((?!.*\\.[a-z0-9]+$).*)/", has: [{ type: "host", value: "docs\\.l2api\\.dev" }], destination: "https://l2api.dev/docs/:path", permanent: true },
    { source: "/:path*", has: [{ type: "host", value: "docs\\.l2api\\.dev" }], destination: "https://l2api.dev/docs/:path*", permanent: true },
    { source: "/explorer", destination: "/explorer/interlude", permanent: false },
    // Monsters moved from /npcs/{id} to /monsters/{id}: one compressed regex
    // rule (poc/scripts/redirect-rules.ts) instead of 2,519 stub pages.
    ...JSON.parse(fs.readFileSync(path.join(here, "monster-redirect-rules.json"), "utf8")).map((source) => ({
      source,
      destination: "/explorer/:c/monsters/:id",
      permanent: true,
    })),
  ],
  headers: [
    { source: "/icons/(.*)", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
    { source: "/(docs|explorer)/_astro/(.*)", headers: [{ key: "Cache-Control", value: IMMUTABLE }] },
    { source: "/explorer/(search|data)/(.*)", headers: [{ key: "Cache-Control", value: IMMUTABLE }] },
  ],
};
fs.writeFileSync(path.join(out, "vercel.json"), `${JSON.stringify(vercelJson, null, 2)}\n`);

// Minimal local project settings so `vercel build` can run without a login.
fs.mkdirSync(path.join(out, ".vercel"), { recursive: true });
fs.writeFileSync(
  path.join(out, ".vercel/project.json"),
  JSON.stringify({ projectId: "prj_poc_local", orgId: "team_poc_local", settings: { framework: null, nodeVersion: "22.x" } })
);

// Summary.
function stats(dir) {
  let files = 0, bytes = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true, recursive: true })) {
    if (e.isFile()) { files++; bytes += fs.statSync(path.join(e.parentPath, e.name)).size; }
  }
  return { files, mb: +(bytes / 1048576).toFixed(1) };
}
const summary = {
  static: stats(pub),
  explorer: stats(path.join(pub, "explorer")),
  docs: stats(path.join(pub, "docs")),
  icons: stats(path.join(pub, "icons")),
  functionCode: stats(path.join(out, "api")),
  functionData: stats(path.join(out, "data")),
  routes: vercelJson.redirects.length + vercelJson.headers.length,
};
console.log(JSON.stringify(summary, null, 2));
