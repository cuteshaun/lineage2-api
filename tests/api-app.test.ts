import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import app from "@l2api/api";
import { ROUTES } from "../apps/api/src/route-table";
import * as itemDetail from "@l2api/api/routes/[chronicle]/items/[id]/route";
import * as itemList from "@l2api/api/routes/[chronicle]/items/route";

// The Hono app must answer exactly like the route modules it mounts (which
// Next.js also serves in production), plus the HTTP behaviour Next.js used to
// provide implicitly. See scripts/audit/contract-probe.ts for the full HTTP check.

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, OPTIONS",
  "access-control-allow-headers": "Content-Type",
};

async function viaHandler(mod: typeof itemDetail, url: string, params: Record<string, string>) {
  const res = await mod.GET(new Request(url), { params: Promise.resolve(params) } as never);
  return { status: res.status, body: await res.text(), cache: res.headers.get("cache-control") };
}

describe("Hono app", () => {
  it("registers every route module", () => {
    const routesDir = path.join(__dirname, "../apps/api/src/routes");
    const files = (readdirSync(routesDir, { recursive: true }) as string[]).filter((f) => f.endsWith("route.ts"));
    expect(ROUTES).toHaveLength(files.length);
  });

  it("returns the handler's response unchanged (detail)", async () => {
    const res = await app.request("/api/interlude/items/57");
    const direct = await viaHandler(itemDetail, "http://localhost/api/interlude/items/57", { chronicle: "interlude", id: "57" });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/json");
    expect(res.headers.get("cache-control")).toBe(direct.cache);
    expect(await res.text()).toBe(direct.body);
  });

  it("passes the query string through (list)", async () => {
    const qs = "?q=sword&grade=c&sort=-name&limit=5&offset=1";
    const res = await app.request(`/api/interlude/items${qs}`);
    const direct = await viaHandler(itemList as never, `http://localhost/api/interlude/items${qs}`, { chronicle: "interlude" });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(direct.body);
  });

  it("keeps JSON errors with no-store", async () => {
    const res = await app.request("/api/interlude/items/999999999");
    expect(res.status).toBe(404);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ error: "Item 999999999 not found", status: 404 });
  });

  it("answers HEAD from GET without a body", async () => {
    const res = await app.request("/api/interlude/items/57", { method: "HEAD" });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/json");
    expect(await res.text()).toBe("");
  });

  it("answers CORS preflight with 204", async () => {
    const res = await app.request("/api/interlude/items/57", {
      method: "OPTIONS",
      headers: { Origin: "https://example.org", "Access-Control-Request-Method": "GET" },
    });
    expect(res.status).toBe(204);
    for (const [k, v] of Object.entries(CORS)) expect(res.headers.get(k)).toBe(v);
  });

  it("rejects other methods on a known route with 405", async () => {
    const res = await app.request("/api/interlude/items/57", { method: "POST" });
    expect(res.status).toBe(405);
  });

  it("redirects a trailing slash with 308", async () => {
    const res = await app.request("/api/interlude/items/57/?a=1");
    expect(res.status).toBe(308);
    expect(res.headers.get("location")).toBe("/api/interlude/items/57?a=1");
  });

  it("returns a JSON 404 for unknown paths", async () => {
    for (const p of ["/api/nope", "/api", "/api/interlude"]) {
      const res = await app.request(p);
      expect(res.status).toBe(404);
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(res.headers.get("access-control-allow-origin")).toBe("*");
      expect(await res.json()).toEqual({ error: "Not found", status: 404 });
    }
  });
});
