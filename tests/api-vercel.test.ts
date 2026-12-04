import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import app from "@l2api/api";
import listener, { handle, restoreOriginalPath } from "../apps/api/src/vercel";

// The Vercel function (scripts/build-site.mjs) receives every /api path
// through a rewrite to `/api?__l2path=…`. Whether the platform hands it the
// original or the rewritten URL, it must answer exactly like the app.

const same = async (a: Response, b: Response) => {
  expect(a.status).toBe(b.status);
  expect(a.headers.get("cache-control")).toBe(b.headers.get("cache-control"));
  expect(await a.text()).toBe(await b.text());
};

describe("restoreOriginalPath", () => {
  it("restores the path from a rewritten URL and keeps the query", () => {
    const r = restoreOriginalPath(new Request("http://x/api?__l2path=interlude%2Fitems&q=sword&limit=2"));
    expect(new URL(r.url).pathname + new URL(r.url).search).toBe("/api/interlude/items?q=sword&limit=2");
  });

  it("keeps a bare /api as /api", () => {
    expect(new URL(restoreOriginalPath(new Request("http://x/api?__l2path=")).url).pathname).toBe("/api");
  });

  it("leaves an original URL untouched", () => {
    const request = new Request("http://x/api/interlude/items/57?__l2path=ignored");
    expect(restoreOriginalPath(request)).toBe(request);
  });
});

describe("Vercel function", () => {
  it("answers rewritten and original URLs like the app", async () => {
    for (const path of ["/api/interlude/items/57", "/api/interlude/items?q=sword&grade=c&limit=5", "/api/nope"]) {
      const url = new URL(path, "http://x");
      const rest = url.pathname.replace(/^\/api\/?/, "");
      const rewritten = `http://x/api?__l2path=${encodeURIComponent(rest)}${url.search ? `&${url.search.slice(1)}` : ""}`;
      await same(await handle(new Request(rewritten)), await app.request(path));
      await same(await handle(new Request(url)), await app.request(path));
    }
  });

  describe("as a Node (req, res) handler", () => {
    let server: http.Server;
    let base: string;
    beforeAll(async () => {
      server = http.createServer((req, res) => void listener(req, res));
      await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
      base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    });
    afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

    it("serves GET, HEAD, OPTIONS and 405 like the app", async () => {
      const rewritten = `${base}/api?__l2path=interlude%2Fitems%2F57`;
      await same(await fetch(rewritten), await app.request("/api/interlude/items/57"));

      const head = await fetch(rewritten, { method: "HEAD" });
      expect(head.status).toBe(200);
      expect(head.headers.get("content-type")).toBe("application/json");
      expect(await head.text()).toBe("");

      const options = await fetch(rewritten, { method: "OPTIONS" });
      expect(options.status).toBe(204);
      expect(options.headers.get("access-control-allow-methods")).toBe("GET, OPTIONS");

      expect((await fetch(rewritten, { method: "POST", body: "{}" })).status).toBe(405);
    });
  });
});
