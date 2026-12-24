import { normalizeRoutes, type Route as VercelRoute } from "@vercel/routing-utils";
import { describe, expect, it } from "vitest";
import { cleanUrlOverrides, siteRoutes } from "../scripts/build-site.mjs";

// The l2api.dev routing table (Build Output API, scripts/build-site.mjs).
// A small matcher replays it the way the platform does: host conditions,
// header and redirect routes, the filesystem, then the routes that handle
// a miss, and the "hit" routes for the file that is served.

type Route = {
  src?: string;
  dest?: string;
  status?: number;
  headers?: Record<string, string>;
  continue?: boolean;
  handle?: string;
  has?: { type: string; value: string }[];
};

// Served paths: clean URLs from the overrides, other files by name.
const FILES = new Set([
  "/index",
  "/about",
  "/404.html",
  "/robots.txt",
  "/sitemap.xml",
  "/icons/x.png",
  "/_astro/a.css",
  "/docs",
  "/docs/endpoints",
  "/docs/404.html",
  "/docs/_astro/d.css",
  "/docs/sitemap-index.xml",
  "/explorer/interlude",
  "/explorer/interlude/items/57",
  "/explorer/404.html",
  "/explorer/_astro/e.js",
  "/explorer/search/interlude/items.0123456789.json",
  "/explorer/data/interlude/items/57/dropped-by.0123456789.json",
  "/explorer/sitemap.xml",
]);

type Resolved = { kind: string; headers?: Record<string, string>; [key: string]: unknown };

function resolve(table: Route[], path: string, host = "l2api.dev"): Resolved {
  const headers: Record<string, string> = {};
  const end = table.findIndex((r) => r.handle === "hit");
  const [routes, hitRoutes] = end < 0 ? [table, []] : [table.slice(0, end), table.slice(end + 1)];
  // The hit routes see the path of the file that is served, for a missing file
  // that of the 404 page. They never replace a header (docs/deployment.md).
  const serve = (file: string, status?: number): Resolved => {
    for (const r of hitRoutes) {
      if (!new RegExp(r.src!).test(file)) continue;
      for (const [k, v] of Object.entries(r.headers!)) headers[k.toLowerCase()] ??= v;
    }
    return { kind: "static", file, status, headers };
  };
  for (const r of routes) {
    if (r.handle === "filesystem") {
      const file = path === "/" ? "/index" : path;
      if (FILES.has(file)) return serve(file);
      continue;
    }
    if (r.has && !r.has.every((h) => h.type === "host" && new RegExp(`^(?:${h.value})$`).test(host))) continue;
    const m = r.src ? new RegExp(r.src).exec(path) : null;
    if (!m) continue;
    const sub = (s: string) => s.replace(/\$(\d+)/g, (_, i) => m[Number(i)] ?? "");
    if (r.continue && r.headers) {
      for (const [k, v] of Object.entries(r.headers)) headers[k.toLowerCase()] = sub(v);
      continue;
    }
    if (r.status && r.headers?.Location) {
      // A redirect carries what earlier rules have set, in this table nothing.
      const earlier = Object.keys(headers).length > 0 ? { headers } : {};
      return { kind: "redirect", status: r.status, location: sub(r.headers.Location), ...earlier };
    }
    if (r.dest && r.status) return serve(sub(r.dest), r.status);
    if (r.dest) return { kind: "function", dest: sub(r.dest), headers };
    if (r.status === 404) return { kind: "notfound" };
  }
  return { kind: "unrouted" };
}

describe("site routes", () => {
  const prod = siteRoutes({ production: true }) as Route[];
  const preview = siteRoutes({ production: false }) as Route[];

  it("sends /api and every /api/* path to the one function", () => {
    expect(resolve(prod, "/api")).toMatchObject({ kind: "function", dest: "/api?__l2path=" });
    expect(resolve(prod, "/api/interlude/items/57")).toMatchObject({ kind: "function", dest: "/api?__l2path=interlude/items/57" });
    expect(resolve(prod, "/api/openapi.json")).toMatchObject({ kind: "function", dest: "/api?__l2path=openapi.json" });
  });

  it("serves every app's pages at clean URLs without a trailing slash", () => {
    expect(resolve(prod, "/")).toMatchObject({ kind: "static", file: "/index" });
    expect(resolve(prod, "/about")).toMatchObject({ kind: "static", file: "/about" });
    expect(resolve(prod, "/docs")).toMatchObject({ kind: "static", file: "/docs" });
    expect(resolve(prod, "/docs/endpoints")).toMatchObject({ kind: "static", file: "/docs/endpoints" });
    expect(resolve(prod, "/explorer/interlude/items/57")).toMatchObject({ kind: "static", file: "/explorer/interlude/items/57" });
    expect(resolve(prod, "/about.html")).toEqual({ kind: "redirect", status: 308, location: "/about" });
    expect(resolve(prod, "/about/")).toEqual({ kind: "redirect", status: 308, location: "/about" });
    expect(resolve(prod, "/docs/endpoints/")).toEqual({ kind: "redirect", status: 308, location: "/docs/endpoints" });
    expect(resolve(prod, "/docs/index")).toEqual({ kind: "redirect", status: 308, location: "/docs" });
    expect(resolve(prod, "/api/interlude/items/57/")).toEqual({ kind: "redirect", status: 308, location: "/api/interlude/items/57" });
  });

  it("keeps the explorer's own redirects under /explorer", () => {
    expect(resolve(prod, "/explorer")).toEqual({ kind: "redirect", status: 307, location: "/explorer/interlude" });
    // A canonical monster linked under /npcs (12774 opens the first id range).
    expect(resolve(prod, "/explorer/interlude/npcs/12774")).toEqual({
      kind: "redirect",
      status: 308,
      location: "/explorer/interlude/monsters/12774",
    });
  });

  it("answers unknown paths with their app's 404 page, served by its file name", () => {
    for (const path of ["/nope", "/404", "/icons/missing.png", "/about/x", "/docsx"]) {
      expect(resolve(prod, path)).toMatchObject({ kind: "static", file: "/404.html", status: 404 });
    }
    for (const path of ["/docs/nope", "/docs/404"]) {
      expect(resolve(prod, path)).toMatchObject({ kind: "static", file: "/docs/404.html", status: 404 });
    }
    for (const path of ["/explorer/nope", "/explorer/interlude/items/999999"]) {
      expect(resolve(prod, path)).toMatchObject({ kind: "static", file: "/explorer/404.html", status: 404 });
    }
    expect(resolve(prod, "/404.html")).toEqual({ kind: "redirect", status: 308, location: "/404" });
    expect(resolve(prod, "/api/nope")).toMatchObject({ kind: "function", dest: "/api?__l2path=nope" });
  });

  it("caches hashed files for a year and icons for a day", () => {
    const cache = (path: string) => resolve(prod, path).headers?.["cache-control"];
    for (const path of [
      "/_astro/a.css",
      "/docs/_astro/d.css",
      "/explorer/_astro/e.js",
      "/explorer/search/interlude/items.0123456789.json",
      "/explorer/data/interlude/items/57/dropped-by.0123456789.json",
    ]) {
      expect(cache(path)).toBe("public, max-age=31536000, immutable");
    }
    expect(cache("/icons/x.png")).toBe("public, max-age=86400, stale-while-revalidate=604800");
    expect(cache("/docs/endpoints")).toBeUndefined();
  });

  it("sets no cache header for a missing file, so nobody keeps its 404", () => {
    for (const path of [
      "/_astro/missing.css",
      "/docs/_astro/missing.css",
      "/explorer/_astro/missing.js",
      "/explorer/search/interlude/items.0000000000.json",
      "/explorer/data/interlude/items/57/dropped-by.0000000000.json",
      "/icons/missing.png",
    ]) {
      expect(resolve(prod, path).status).toBe(404);
      expect(resolve(prod, path).headers).toEqual({});
      expect(resolve(preview, path).headers).toEqual({ "x-robots-tag": "noindex, nofollow, noarchive" });
    }
    // The same for every rule that is added later: none may run before a file was found.
    const setsCaching = (r: Route) => Object.keys(r.headers ?? {}).some((name) => name.toLowerCase() === "cache-control");
    expect(prod.slice(0, prod.findIndex((r) => r.handle === "hit")).filter(setsCaching)).toEqual([]);
  });

  it("is a table that Vercel accepts", () => {
    for (const table of [prod, preview]) expect(normalizeRoutes(table as VercelRoute[]).error).toBeNull();
  });

  it("marks the pages, files, API answers and 404s of a preview noindex, but nothing in production", () => {
    const robots = (table: Route[], path: string) => resolve(table, path).headers?.["x-robots-tag"];
    for (const path of ["/about", "/docs/endpoints", "/icons/x.png", "/api/interlude/items/57", "/nope", "/docs/nope"]) {
      expect(robots(preview, path)).toBe("noindex, nofollow, noarchive");
      expect(robots(prod, path)).toBeUndefined();
    }
  });

  it("does not mark the redirects of a preview: they end the routing before the noindex rule", () => {
    // Whether Vercel adds a header of its own to them, only a preview can tell
    // (docs/deployment.md, "Check on a preview").
    for (const [path, status, location] of [
      ["/about.html", 308, "/about"],
      ["/docs/", 308, "/docs"],
      ["/explorer", 307, "/explorer/interlude"],
      ["/explorer/interlude/npcs/12774", 308, "/explorer/interlude/monsters/12774"],
      ["/api/interlude/items/57/", 308, "/api/interlude/items/57"],
    ] as const) {
      expect(resolve(preview, path)).toEqual({ kind: "redirect", status, location });
    }
  });

  it("redirects every docs.l2api.dev URL to l2api.dev/docs in one hop", () => {
    const docs = (path: string) => resolve(prod, path, "docs.l2api.dev");
    const moved = (location: string) => ({ kind: "redirect", status: 308, location });
    expect(docs("/")).toEqual(moved("https://l2api.dev/docs"));
    expect(docs("/endpoints/")).toEqual(moved("https://l2api.dev/docs/endpoints"));
    expect(docs("/endpoints")).toEqual(moved("https://l2api.dev/docs/endpoints"));
    expect(docs("/sitemap-index.xml")).toEqual(moved("https://l2api.dev/docs/sitemap-index.xml"));
  });

  it("redirects every explorer.l2api.dev URL in one hop: pages to /explorer, the API and icons to their own paths", () => {
    const explorer = (path: string) => resolve(prod, path, "explorer.l2api.dev");
    const moved = (location: string) => ({ kind: "redirect", status: 308, location });
    expect(explorer("/")).toEqual(moved("https://l2api.dev/explorer"));
    expect(explorer("/interlude/items/57")).toEqual(moved("https://l2api.dev/explorer/interlude/items/57"));
    expect(explorer("/interlude/")).toEqual(moved("https://l2api.dev/explorer/interlude"));
    expect(explorer("/search/interlude/items.0123456789.json")).toEqual(
      moved("https://l2api.dev/explorer/search/interlude/items.0123456789.json")
    );
    expect(explorer("/api")).toEqual(moved("https://l2api.dev/api"));
    expect(explorer("/api/interlude/items/57")).toEqual(moved("https://l2api.dev/api/interlude/items/57"));
    expect(explorer("/icons/x.png")).toEqual(moved("https://l2api.dev/icons/x.png"));
  });

  it("leaves l2api.dev itself out of the subdomain redirects", () => {
    expect(resolve(prod, "/", "l2api.dev")).toMatchObject({ kind: "static", file: "/index" });
    expect(resolve(prod, "/", "lineage2-abc123-cuteshauns-projects.vercel.app")).toMatchObject({ kind: "static", file: "/index" });
    expect(resolve(prod, "/", "lineage2-api-git-main-cuteshauns-projects.vercel.app")).toMatchObject({ kind: "static", file: "/index" });
  });

  it("redirects pages on lineage2-api.vercel.app to l2api.dev and keeps serving the API there", () => {
    const alias = (path: string) => resolve(prod, path, "lineage2-api.vercel.app");
    const moved = (location: string) => ({ kind: "redirect", status: 308, location });
    expect(alias("/")).toEqual(moved("https://l2api.dev/"));
    expect(alias("/about")).toEqual(moved("https://l2api.dev/about"));
    expect(alias("/docs/endpoints")).toEqual(moved("https://l2api.dev/docs/endpoints"));
    expect(alias("/explorer/interlude/items/57")).toEqual(moved("https://l2api.dev/explorer/interlude/items/57"));
    expect(alias("/api")).toMatchObject({ kind: "function", dest: "/api?__l2path=" });
    expect(alias("/api/interlude/items/57")).toMatchObject({ kind: "function", dest: "/api?__l2path=interlude/items/57" });
  });

  it("gives every page but the 404 pages a clean URL, nested index pages their directory", () => {
    expect(
      cleanUrlOverrides([
        "index.html",
        "about.html",
        "404.html",
        "docs/index.html",
        "docs/endpoints/index.html",
        "docs/404.html",
        "explorer/interlude.html",
        "explorer/interlude/items/404.html",
        "explorer/404.html",
      ])
    ).toEqual({
      "index.html": { path: "index" },
      "about.html": { path: "about" },
      "docs/index.html": { path: "docs" },
      "docs/endpoints/index.html": { path: "docs/endpoints" },
      "explorer/interlude.html": { path: "explorer/interlude" },
      // Item 404 is a page like any other.
      "explorer/interlude/items/404.html": { path: "explorer/interlude/items/404" },
    });
  });
});
