/**
 * PoC: the public API as a Hono application.
 *
 * Importable without side effects — no server is started here. Runtime
 * adapters live next to it (node.ts for local development, the Vercel
 * function entry in poc/deploy). The Explorer build calls it in-process via
 * `app.request()` (dogfooding without network).
 *
 * Every existing route handler is mounted unchanged. Behaviour that Next.js
 * used to provide implicitly is reproduced explicitly so the HTTP contract
 * stays the same (verified with scripts/audit/contract-probe.ts):
 *   - HEAD is answered from GET (Hono does this natively);
 *   - OPTIONS uses each module's own CORS preflight handler;
 *   - other methods on a known route return 405 with an empty body;
 *   - a trailing slash redirects 308 to the slash-less path.
 * One approved difference: unknown paths return a JSON 404
 * (`{ error, status }`, `Cache-Control: no-store`) instead of an HTML page.
 */
import { Hono } from "hono";
import { jsonError } from "../../../src/lib/api/responses";
import { ROUTES } from "./routes.generated";

const NOT_ALLOWED = ["POST", "PUT", "PATCH", "DELETE"];

export function createApp(): Hono {
  const app = new Hono({ strict: true });

  for (const [path, mod] of ROUTES) {
    app.get(path, (c) =>
      mod.GET(c.req.raw, { params: Promise.resolve(c.req.param()) })
    );
    app.options(path, () => mod.OPTIONS());
    app.on(NOT_ALLOWED, path, () => new Response(null, { status: 405 }));
  }

  // Runs only when no route matched, so ordinary requests pay nothing.
  app.notFound((c) => {
    const { pathname, search } = new URL(c.req.url);
    if (pathname.length > 1 && pathname.endsWith("/")) {
      return new Response(null, {
        status: 308,
        headers: { Location: pathname.replace(/\/+$/, "") + search },
      });
    }
    return jsonError("Not found", 404);
  });

  return app;
}

const app = createApp();
export default app;
