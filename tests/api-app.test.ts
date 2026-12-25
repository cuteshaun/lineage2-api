import { readdirSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import app, { createApp } from "@l2api/api";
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

// A bug in a handler, or a deployment without its dataset. Hono's own answer
// would be a plain-text 500 without any of the promised headers.
describe("unexpected failures", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  /** The complete answer, so nothing about the cause can be in it. */
  async function expectJson500(res: Response, body: unknown = { error: "Internal server error", status: 500 }) {
    expect(res.status).toBe(500);
    expect(Object.fromEntries(res.headers)).toEqual({ ...CORS, "cache-control": "no-store", "content-type": "application/json" });
    const text = await res.text();
    expect(text && JSON.parse(text)).toEqual(body);
  }

  it.each([
    ["throws", (cause: Error) => () => { throw cause; }],
    ["rejects", (cause: Error) => () => Promise.reject(cause)],
  ])("answers with a JSON 500 when a handler %s, and logs the cause", async (_, handler) => {
    const cause = new Error("cannot open /var/task/data/secret.json");
    const failing = createApp();
    failing.get("/api/failing", handler(cause));

    await expectJson500(await failing.request("/api/failing"));
    await expectJson500(await failing.request("/api/failing", { method: "HEAD" }), "");
    expect(vi.mocked(console.error).mock.calls).toEqual([[cause], [cause]]);
  });

  // Hono 4 hands onError nothing but Error objects (docs/limitations.md, "Error
  // handling"). If this fails after an upgrade, the gap is closed: update the docs.
  it.each([
    ["throws", () => { throw "text"; }],
    ["rejects with", () => Promise.reject("text")],
  ])("does not see a value that is no Error when a handler %s it", async (_, handler) => {
    const failing = createApp();
    failing.get("/api/failing", handler);

    await expect(async () => failing.request("/api/failing")).rejects.toBe("text");
    expect(console.error).not.toHaveBeenCalled();
  });

  it("answers the same on every endpoint that cannot read the dataset, and leaves the other errors as they are", async () => {
    vi.stubEnv("L2API_ROOT", path.join(__dirname, "no-such-folder"));
    vi.resetModules(); // the dataset that is already loaded
    const { default: withoutData } = await import("@l2api/api");

    for (const [route] of ROUTES) {
      if (route === "/api/openapi.json") continue; // part of the code, not of the dataset
      await expectJson500(await withoutData.request(route.replace(":chronicle", "interlude").replace(":id", "57")));
    }
    expect((await withoutData.request("/api/openapi.json")).status).toBe(200);

    for (const [url, status, error] of [
      ["/api/interlude/items/abc", 400, "Invalid id: abc"],
      ["/api/bogus/items", 404, "Unknown chronicle: bogus"],
      ["/api/nope", 404, "Not found"],
    ] as const) {
      const res = await withoutData.request(url);
      expect(res.status).toBe(status);
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(await res.json()).toEqual({ error, status });
    }
  });
});
