// Local emulation of the assembled deployment, driven by the route table that
// the official `vercel build` compiled from out/vercel.json
// (.vercel/output/config.json): redirects, header rules, cleanUrls
// overrides, the filesystem phase, the /api rewrite to one function and the
// error phase. Run from poc/deploy/out after `npx vercel build`:
//   node ../serve-local.mjs [port]
// It is an emulation, not the platform: CDN caching, regions and the exact
// URL the function receives after a rewrite still need a real preview.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const port = Number(process.argv[2] ?? 43400);
const out = path.resolve(".vercel/output");
const staticRoot = path.join(out, "static");
const config = JSON.parse(fs.readFileSync(path.join(out, "config.json"), "utf8"));
const api = await import(path.resolve("api/index.mjs"));

// cleanUrls: the build maps every foo.html to the path "foo".
const overrides = new Map();
for (const [file, o] of Object.entries(config.overrides ?? {})) overrides.set(`/${o.path ?? file}`, path.join(staticRoot, file));

const TYPES = { ".html": "text/html; charset=utf-8", ".json": "application/json", ".js": "application/javascript", ".css": "text/css", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2", ".ico": "image/x-icon", ".xml": "application/xml", ".txt": "text/plain; charset=utf-8", ".svg": "image/svg+xml" };

function staticFile(p) {
  // Directory requests resolve to "<dir>/index" (index.html is overridden to path "index").
  const o = overrides.get(p) ?? overrides.get(`${p.replace(/\/$/, "")}/index`);
  if (o) return o;
  const f = path.join(staticRoot, decodeURIComponent(p));
  if (f.startsWith(staticRoot) && fs.existsSync(f) && fs.statSync(f).isFile()) return f;
  return null;
}

const routes = config.routes.map((r) => ({ ...r, re: r.src ? new RegExp(r.src) : null }));
const hasOk = (route, req, host) =>
  !route.has || route.has.every((h) => (h.type === "host" ? new RegExp(`^${h.value}$`).test(host) : true));

async function callFunction(req, host, res, extra) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  // Hand the function the rewritten URL, like the platform route does
  // (dest "/api?path=$1"); the adapter must restore the original path.
  const request = new Request(`http://${host}${req.__dest}`, { method: req.method, headers: req.headers, body: ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(chunks) });
  const handler = api[req.method];
  const response = handler ? await handler(request) : new Response(null, { status: 405 });
  const headers = { ...extra, ...Object.fromEntries(response.headers), "x-served-by": "function" };
  if (!headers["cache-control"]) headers["cache-control"] = "public, max-age=0, must-revalidate"; // platform default
  res.writeHead(response.status, headers);
  res.end(Buffer.from(await response.arrayBuffer()));
}

http
  .createServer(async (req, res) => {
    const host = (req.headers.host ?? "").split(":")[0];
    const url = new URL(req.url, `http://${host}`);
    const p = url.pathname;
    const extra = {};
    let phase = "main";
    for (const route of routes) {
      if (route.handle === "filesystem") {
        const f = staticFile(p);
        if (f) {
          res.writeHead(200, { "content-type": TYPES[path.extname(f)] ?? "application/octet-stream", "cache-control": "public, max-age=0, must-revalidate", ...extra, "x-served-by": "static" });
          return res.end(req.method === "HEAD" ? undefined : fs.readFileSync(f));
        }
        continue;
      }
      if (route.handle === "error") { phase = "error"; continue; }
      if (phase === "error") break;
      const m = route.re?.exec(p);
      if (!m || !hasOk(route, req, host)) continue;
      const sub = (s) => s.replace(/\$(\d+)/g, (_, i) => m[Number(i)] ?? "");
      if (route.continue && route.headers) { for (const [k, v] of Object.entries(route.headers)) extra[k.toLowerCase()] = sub(v); continue; }
      if (route.status && route.headers?.Location) {
        res.writeHead(route.status, { location: sub(route.headers.Location) + (url.search && !route.headers.Location.includes("?") ? url.search : "") });
        return res.end();
      }
      if (route.dest && route.dest.startsWith("/api")) { req.__dest = sub(route.dest) + (url.search ? `&${url.search.slice(1)}` : ""); return callFunction(req, host, res, extra); }
      if (route.status === 404) break;
    }
    res.writeHead(404, { "content-type": "text/html; charset=utf-8", "x-served-by": "static" });
    res.end(fs.readFileSync(path.join(staticRoot, "404.html")));
  })
  .listen(port, "127.0.0.1", () => console.log(`assembled site (compiled routes) on http://127.0.0.1:${port}`));
