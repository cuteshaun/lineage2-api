import { isChronicle, type Chronicle } from "@l2api/core";
import { parsePaginationParams, type Pagination } from "@l2api/core/query";

export type ParsedRouteParams =
  | { ok: true; chronicle: Chronicle; id: number }
  | { ok: false; response: Response };

export type ParsedChronicleParam =
  | { ok: true; chronicle: Chronicle }
  | { ok: false; response: Response };

export interface ListMeta {
  total: number;
  limit: number;
  offset: number;
}

/**
 * Successful responses: CDN-friendly stale-while-revalidate.
 *   - `max-age=300` — browser revalidates after 5 minutes.
 *   - `s-maxage=86400` — shared CDN holds for 24 hours.
 *   - `stale-while-revalidate=604800` — CDN may serve stale up to a
 *     week while revalidating in the background.
 *
 * Data is immutable per deploy (regenerated only via `pnpm build:data`),
 * so a long shared cache + short browser TTL gives correctness on
 * post-deploy revalidation without hammering the origin.
 */
export const SUCCESS_CACHE_CONTROL =
  "public, max-age=300, s-maxage=86400, stale-while-revalidate=604800";

/**
 * Error responses: never cache. A 4xx/5xx is a client- or
 * server-state signal, not a content artefact — letting a CDN cache
 * "not found" or "bad request" for any duration would tomb-stone
 * typo'd ids on every edge that touched them.
 */
export const ERROR_CACHE_CONTROL = "no-store";

export const CORS_HEADERS: HeadersInit = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const corsHeaders = CORS_HEADERS;

const baseHeaders: HeadersInit = {
  "Cache-Control": SUCCESS_CACHE_CONTROL,
  ...corsHeaders,
};

const errorHeaders: HeadersInit = {
  "Cache-Control": ERROR_CACHE_CONTROL,
  ...corsHeaders,
};

export function jsonOk<T>(data: T, status = 200): Response {
  return Response.json({ data }, { status, headers: baseHeaders });
}

export function jsonList<T>(
  data: T[],
  meta: ListMeta,
  status = 200
): Response {
  return Response.json({ data, meta }, { status, headers: baseHeaders });
}

export function jsonError(error: string, status: number): Response {
  return Response.json(
    { error, status },
    { status, headers: errorHeaders }
  );
}

/**
 * Validate the `chronicle` and `id` route params for entity endpoints.
 * Returns either parsed values or an early error response.
 */
export function parseEntityParams(params: {
  chronicle: string;
  id: string;
}): ParsedRouteParams {
  if (!isChronicle(params.chronicle)) {
    return {
      ok: false,
      response: jsonError(`Unknown chronicle: ${params.chronicle}`, 404),
    };
  }

  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return {
      ok: false,
      response: jsonError(`Invalid id: ${params.id}`, 400),
    };
  }

  return { ok: true, chronicle: params.chronicle, id };
}

/** Validate the `chronicle` route param for list endpoints (no id). */
export function parseChronicleParam(params: {
  chronicle: string;
}): ParsedChronicleParam {
  if (!isChronicle(params.chronicle)) {
    return {
      ok: false,
      response: jsonError(`Unknown chronicle: ${params.chronicle}`, 404),
    };
  }
  return { ok: true, chronicle: params.chronicle };
}

/**
 * Parse `limit` and `offset` from URL search params (rules in
 * `parsePaginationParams`, shared with browser clients via @l2api/core/query).
 * - limit defaults to 50, clamped to [1, 200]
 * - offset defaults to 0, must be >= 0
 */
export function parsePagination(
  search: URLSearchParams
):
  | { ok: true; pagination: Pagination }
  | { ok: false; response: Response } {
  const result = parsePaginationParams(search);
  if (!result.ok) return { ok: false, response: jsonError(result.error, 400) };
  return { ok: true, pagination: result.value };
}

/**
 * Handle CORS preflight OPTIONS requests.
 * Returns 204 No Content with appropriate CORS headers.
 */
export function handleCorsOptions(): Response {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}
