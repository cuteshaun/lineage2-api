/**
 * The public API as a Hono application.
 *
 * Importable without side effects: no server starts here. Runtime adapters
 * live next to it (node.ts for local development). Tests and static site
 * builds call it in-process with `app.request()`.
 *
 * Behaviour Next.js provided implicitly is reproduced explicitly so the HTTP
 * contract stays the same (scripts/audit/contract-probe.ts):
 *   - HEAD is answered from GET (Hono does this natively);
 *   - OPTIONS uses each route module's CORS preflight handler;
 *   - other methods on a known route return 405 with an empty body;
 *   - a trailing slash redirects 308 to the slash-less path.
 * Unknown paths return a JSON 404 (`{ error, status }`, no-store) instead of
 * Next.js's HTML page, and an unexpected failure returns a JSON 500.
 */
import { Hono } from "hono";
import { jsonError } from "./responses";
import { ROUTES } from "./route-table";

const NOT_ALLOWED = ["POST", "PUT", "PATCH", "DELETE"];

export function createApp(): Hono {
  const app = new Hono({ strict: true });

  for (const [path, mod] of ROUTES) {
    app.get(path, (c) => mod.GET(c.req.raw, { params: Promise.resolve(c.req.param()) }));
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

  // A handler threw: a bug or a broken deployment. Only the function log gets
  // the cause, because its message can contain paths and other internals.
  // Hono 4 calls this for Error objects only, so never throw anything else
  // (docs/limitations.md, "Error handling").
  app.onError((error) => {
    console.error(error);
    return jsonError("Internal server error", 500);
  });

  return app;
}

const app = createApp();
export default app;
