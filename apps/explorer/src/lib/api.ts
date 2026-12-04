/**
 * Build-time API client. Pages read data through the public API app
 * in-process (`app.request()` on @l2api/api): the same routing, validation,
 * DTO mapping and JSON the public API serves, with no network and no
 * dependency on the production API. Server-only: never import from islands.
 *
 * A failed request aborts the build (`apiGet*`), so a broken page is never
 * published. `apiFetch` is for the few endpoints where 404 means "no data".
 */
import app from "@l2api/api";

export interface ListMeta {
  total: number;
  limit: number;
  offset: number;
}

export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number };

async function request(path: string): Promise<Response> {
  const res = await app.request(path);
  if (!res.ok && res.status !== 404) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(`build-time API request failed: ${path} -> ${res.status} ${body.error ?? ""}`);
  }
  return res;
}

/** `{ data }` of an endpoint, or its status when it answers 404. */
export async function apiFetch<T>(path: string): Promise<ApiResult<T>> {
  const res = await request(path);
  if (!res.ok) return { ok: false, status: res.status };
  return { ok: true, data: ((await res.json()) as { data: T }).data };
}

/** `data` of an endpoint the page cannot do without. */
export async function apiGet<T>(path: string): Promise<T> {
  const res = await request(path);
  if (!res.ok) throw new Error(`build-time API request failed: ${path} -> ${res.status}`);
  return ((await res.json()) as { data: T }).data;
}

/** One page of a list endpoint, with its meta. */
export async function apiGetList<T>(path: string): Promise<{ data: T[]; meta: ListMeta }> {
  const res = await request(path);
  if (!res.ok) throw new Error(`build-time API request failed: ${path} -> ${res.status}`);
  return (await res.json()) as { data: T[]; meta: ListMeta };
}

/** Every row of a paginated list endpoint. */
export async function apiGetAll<T>(path: string): Promise<T[]> {
  const out: T[] = [];
  const sep = path.includes("?") ? "&" : "?";
  for (let offset = 0; ; offset += 200) {
    const page = await apiGetList<T>(`${path}${sep}limit=200&offset=${offset}`);
    out.push(...page.data);
    if (out.length >= page.meta.total || page.data.length === 0) return out;
  }
}
