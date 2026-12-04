/**
 * Vercel Node.js function adapter (Web handler signature, one export per
 * method). Deployed as `api/index.mjs` behind a `/api/:path*` → `/api`
 * rewrite, which `vercel build` compiles to `dest: "/api?path=$1"`.
 * (A `[...path]` file name is not a catch-all for non-framework projects:
 * `vercel build` maps it to a single segment.)
 *
 * The Hono app routes on the original path. If the platform hands the
 * function the rewritten URL (`/api?path=interlude/items/57`), the original
 * path is restored here; if it hands over the original URL, nothing changes.
 * Which one happens must be confirmed on a preview deployment.
 */
import app from "./app";

export function restoreOriginalPath(request: Request): Request {
  const url = new URL(request.url);
  const rewritten = url.searchParams.get("path");
  if (url.pathname !== "/api" || rewritten === null) return request;
  // `/api` itself arrives as `/api?path=` — keep it `/api` (not `/api/`,
  // which would answer 308 back to `/api`: a redirect loop).
  url.pathname = rewritten ? `/api/${rewritten}` : "/api";
  url.searchParams.delete("path");
  return new Request(url, request);
}

const handle = (request: Request) => app.fetch(restoreOriginalPath(request));

export const GET = handle;
export const HEAD = handle;
export const OPTIONS = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
