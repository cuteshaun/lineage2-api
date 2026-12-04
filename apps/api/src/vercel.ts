/**
 * The API as one Vercel Node.js function (Build Output API; assembled by
 * scripts/build-site.mjs and bundled by apps/api/scripts/bundle.mjs).
 *
 * It is a classic `(req, res)` Node handler built with @hono/node-server,
 * the signature every Node launcher supports.
 *
 * The platform sends `/api` and every `/api/*` path here through a rewrite
 * to `/api?__l2path=<rest of the path>`. If the function receives that
 * rewritten URL, the original path is restored before Hono routes it; if it
 * receives the original URL, nothing changes.
 */
import { getRequestListener } from "@hono/node-server";
import app from "./app";

export const REWRITE_PARAM = "__l2path";

export function restoreOriginalPath(request: Request): Request {
  const url = new URL(request.url);
  const rest = url.searchParams.get(REWRITE_PARAM);
  if (url.pathname !== "/api" || rest === null) return request;
  // A bare `/api` arrives as `?__l2path=` (empty): keep it `/api`, not
  // `/api/`, which would answer 308 back to `/api`.
  url.pathname = rest ? `/api/${rest}` : "/api";
  url.searchParams.delete(REWRITE_PARAM);
  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  return new Request(url, {
    method: request.method,
    headers: request.headers,
    body: hasBody ? request.body : undefined,
    // Required by Node's fetch for a streamed body.
    ...(hasBody ? { duplex: "half" } : {}),
  } as RequestInit);
}

/** Web-standard entry: the same handling without the Node adapter. */
export const handle = (request: Request) => app.fetch(restoreOriginalPath(request));

export default getRequestListener(handle);
