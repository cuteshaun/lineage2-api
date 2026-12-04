import { describe, expect, it } from "vitest";
import { cleanUrlOverrides, siteRoutes } from "../scripts/build-site.mjs";

// The l2api.dev routing table (Build Output API, scripts/build-site.mjs).
// A small matcher replays it the way the platform does: header and
// redirect routes, the filesystem, then the routes that handle a miss.

type Route = { src?: string; dest?: string; status?: number; headers?: Record<string, string>; continue?: boolean; handle?: string };

// Served paths: clean URLs from the overrides, other files by name.
const FILES = new Set(["/index", "/about", "/404.html", "/robots.txt", "/icons/x.png", "/_astro/a.css"]);

type Resolved = { kind: string; headers?: Record<string, string>; [key: string]: unknown };

function resolve(routes: Route[], path: string): Resolved {
  const headers: Record<string, string> = {};
  let phase = "main";
  for (const r of routes) {
    if (r.handle === "filesystem") {
      const file = path === "/" ? "/index" : path;
      if (FILES.has(file)) return { kind: "static", file, headers };
      continue;
    }
    if (r.handle === "error") {
      phase = "error";
      continue;
    }
    const m = r.src ? new RegExp(r.src).exec(path) : null;
    if (!m) continue;
    const sub = (s: string) => s.replace(/\$(\d+)/g, (_, i) => m[Number(i)] ?? "");
    if (phase === "error") return { kind: "static", file: r.dest, status: r.status, headers };
    if (r.continue && r.headers) {
      for (const [k, v] of Object.entries(r.headers)) headers[k.toLowerCase()] = sub(v);
      continue;
    }
    if (r.status && r.headers?.Location) return { kind: "redirect", status: r.status, location: sub(r.headers.Location) };
    if (r.dest && r.status) return { kind: "static", file: sub(r.dest), status: r.status, headers };
    if (r.dest) return { kind: "function", dest: sub(r.dest), headers };
    if (r.status === 404) return { kind: "notfound" };
  }
  return { kind: "error-phase-missed" };
}

describe("site routes", () => {
  const prod = siteRoutes({ production: true }) as Route[];
  const preview = siteRoutes({ production: false }) as Route[];

  it("sends /api and every /api/* path to the one function", () => {
    expect(resolve(prod, "/api")).toMatchObject({ kind: "function", dest: "/api?__l2path=" });
    expect(resolve(prod, "/api/interlude/items/57")).toMatchObject({ kind: "function", dest: "/api?__l2path=interlude/items/57" });
    expect(resolve(prod, "/api/openapi.json")).toMatchObject({ kind: "function", dest: "/api?__l2path=openapi.json" });
  });

  it("serves pages at clean URLs without a trailing slash", () => {
    expect(resolve(prod, "/")).toMatchObject({ kind: "static", file: "/index" });
    expect(resolve(prod, "/about")).toMatchObject({ kind: "static", file: "/about" });
    expect(resolve(prod, "/about.html")).toEqual({ kind: "redirect", status: 308, location: "/about" });
    expect(resolve(prod, "/about/")).toEqual({ kind: "redirect", status: 308, location: "/about" });
    expect(resolve(prod, "/api/interlude/items/57/")).toEqual({ kind: "redirect", status: 308, location: "/api/interlude/items/57" });
  });

  it("answers unknown pages with the 404 page, served by its file name", () => {
    for (const path of ["/nope", "/404", "/icons/missing.png", "/about/x"]) {
      expect(resolve(prod, path)).toMatchObject({ kind: "static", file: "/404.html", status: 404 });
    }
    expect(resolve(prod, "/404.html")).toEqual({ kind: "redirect", status: 308, location: "/404" });
    expect(resolve(prod, "/api/nope")).toMatchObject({ kind: "function", dest: "/api?__l2path=nope" });
  });

  it("gives every page but the 404 page a clean URL", () => {
    expect(cleanUrlOverrides(["index.html", "about.html", "404.html"])).toEqual({
      "index.html": { path: "index" },
      "about.html": { path: "about" },
    });
  });

  it("caches hashed assets for a year and icons for a day", () => {
    expect(resolve(prod, "/_astro/a.css").headers?.["cache-control"]).toBe("public, max-age=31536000, immutable");
    expect(resolve(prod, "/icons/x.png").headers?.["cache-control"]).toBe("public, max-age=86400, stale-while-revalidate=604800");
  });

  it("marks every preview response noindex, and no production response", () => {
    expect(resolve(preview, "/about").headers?.["x-robots-tag"]).toBe("noindex, nofollow, noarchive");
    expect(resolve(preview, "/api/interlude/items/57").headers?.["x-robots-tag"]).toBe("noindex, nofollow, noarchive");
    expect(resolve(prod, "/about").headers?.["x-robots-tag"]).toBeUndefined();
  });
});
