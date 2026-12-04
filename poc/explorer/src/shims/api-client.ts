/**
 * Build-time replacement for the explorer's HTTP API client.
 *
 * Same exports and result shapes as the legacy client, but requests go to
 * the Hono application in-process via `app.request()`: the explorer still
 * consumes the public API contract end to end (routing, validation, DTO
 * mapping, JSON serialization) without any network request.
 * Server-only — never import from island code.
 */
import app from "@l2api-poc/api";

export interface ApiSuccess<T> {
  ok: true;
  data: T;
}
export interface ApiNotFound {
  ok: false;
  status: 404;
}
export interface ApiError {
  ok: false;
  status: number;
  error: string;
}
export type ApiResult<T> = ApiSuccess<T> | ApiNotFound | ApiError;

export interface ListResponse<T> {
  data: T[];
  meta: { total: number; limit: number; offset: number };
}

export const apiStats = { requests: 0 };

// The page template and its metadata read the same entity right after each
// other; a tiny cache avoids doing that request twice.
const recent = new Map<string, Response>();
async function request(path: string): Promise<Response> {
  const hit = recent.get(path);
  if (hit) return hit.clone();
  apiStats.requests++;
  const res = await app.request(path);
  recent.set(path, res.clone());
  if (recent.size > 16) recent.delete(recent.keys().next().value!);
  return res;
}

export function apiErrorMessage(result: ApiNotFound | ApiError, fallback: string): string {
  return "error" in result ? result.error : fallback;
}

export async function apiFetch<T>(path: string, _opts?: unknown): Promise<ApiResult<T>> {
  const res = await request(path);
  if (res.status === 404) return { ok: false, status: 404 };
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    return { ok: false, status: res.status, error: body.error ?? `API ${path} returned ${res.status}` };
  }
  const body = (await res.json()) as { data: T };
  return { ok: true, data: body.data };
}

export async function apiFetchList<T>(
  path: string,
  _opts?: unknown
): Promise<{ ok: true; data: T[]; meta: ListResponse<T>["meta"] } | { ok: false; status: number; error: string }> {
  const res = await request(path);
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    return { ok: false, status: res.status, error: body.error ?? `API ${path} returned ${res.status}` };
  }
  const body = (await res.json()) as ListResponse<T>;
  return { ok: true, data: body.data, meta: body.meta };
}

/** Throwing variant for build scripts: any non-2xx fails the build. */
export async function apiGet<T>(path: string): Promise<T> {
  apiStats.requests++;
  const res = await app.request(path);
  if (!res.ok) throw new Error(`build-time API request failed: ${path} -> ${res.status}`);
  return (await res.json()) as T;
}
