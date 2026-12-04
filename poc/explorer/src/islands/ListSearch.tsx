/**
 * Client island: search / filter / sort / paginate a list entirely in the
 * browser over a static, content-hashed index of the API's list DTO rows.
 *
 * - The first page (default order) is in the static HTML for SEO.
 * - The index is fetched once, lazily, on the first query.
 * - Filtering/sorting/pagination run the same `queryItems` / `queryNpcs`
 *   functions as the API (src/lib/query/list-query.ts), so a given URL
 *   shows the same rows as `/api/{chronicle}/{entity}?<same params>`.
 * - URL query params are the state (shareable, back/forward work).
 */
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { queryItems, queryNpcs, type ItemSortField, type NpcSortField, type SortSpec } from "@/lib/query/list-query";
import { ItemIcon } from "../../legacy/components/explorer/ItemIcon";
import { NpcsTable } from "../../legacy/components/explorer/NpcsTable";
import type { ItemListDto } from "@/lib/api/dto/item";
import type { NpcListDto } from "@/lib/api/dto/npc";

export const PAGE_SIZE = 50;

type Entity = "items" | "npcs" | "monsters";
type Row = ItemListDto | NpcListDto;

export interface ListSearchProps {
  entity: Entity;
  chronicle: string;
  indexUrl: string;
  initialRows: Row[];
  total: number;
  itemTypes?: string[];
  itemGrades?: string[];
  npcTypes?: string[];
}

const ITEM_SORTS: ItemSortField[] = ["id", "name", "grade"];
const NPC_SORTS: NpcSortField[] = ["id", "name", "level"];

type Parsed = { ok: true; offset: number; opts: Record<string, unknown> } | { ok: false; error: string };

function parseSort<F extends string>(raw: string | null, fields: readonly F[]): SortSpec<F> | null | undefined {
  if (!raw) return null;
  const desc = raw.startsWith("-");
  const field = (desc ? raw.slice(1) : raw) as F;
  return fields.includes(field) ? { field, direction: desc ? "desc" : "asc" } : undefined;
}

function parseInteger(raw: string | null): number | null | undefined {
  if (raw === null || raw === "") return null;
  return /^-?\d+$/.test(raw) ? Number(raw) : undefined;
}

/** Mirrors the route-level validation of the API list endpoints. */
function parseParams(props: ListSearchProps, sp: URLSearchParams): Parsed {
  const offset = parseInteger(sp.get("offset"));
  if (offset === undefined || (offset ?? 0) < 0) return { ok: false, error: "Invalid offset: must be >= 0" };
  const q = sp.get("q");
  if (props.entity === "items") {
    const type = sp.get("type")?.toLowerCase() || null;
    const grade = sp.get("grade")?.toLowerCase() || null;
    if (type && !props.itemTypes!.includes(type)) return { ok: false, error: `Invalid type: ${sp.get("type")}` };
    if (grade && !props.itemGrades!.includes(grade)) return { ok: false, error: `Invalid grade: ${sp.get("grade")}` };
    const sort = parseSort(sp.get("sort"), ITEM_SORTS);
    if (sort === undefined) return { ok: false, error: `Invalid sort: "${sp.get("sort")}"` };
    return { ok: true, offset: offset ?? 0, opts: { q, type, grade, sort } };
  }
  const levelMin = parseInteger(sp.get("levelMin"));
  const levelMax = parseInteger(sp.get("levelMax"));
  if (levelMin === undefined) return { ok: false, error: "Invalid levelMin: must be an integer" };
  if (levelMax === undefined) return { ok: false, error: "Invalid levelMax: must be an integer" };
  const rawType = sp.get("npcType");
  const npcType = rawType ? props.npcTypes!.find((t) => t.toLowerCase() === rawType.toLowerCase()) : null;
  if (rawType && !npcType) return { ok: false, error: `Invalid npcType: ${rawType}` };
  const sort = parseSort(sp.get("sort"), NPC_SORTS);
  if (sort === undefined) return { ok: false, error: `Invalid sort: "${sp.get("sort")}"` };
  return { ok: true, offset: offset ?? 0, opts: { q, levelMin, levelMax, npcType, sort } };
}

const indexCache = new Map<string, Promise<Row[]>>();
function loadIndex(url: string): Promise<Row[]> {
  let p = indexCache.get(url);
  if (!p) {
    p = fetch(url).then(async (r) => {
      if (!r.ok) throw new Error(`index ${r.status}`);
      return ((await r.json()) as { data: Row[] }).data;
    });
    indexCache.set(url, p);
  }
  return p;
}

export function runQuery(entity: Entity, rows: Row[], offset: number, opts: Record<string, unknown>) {
  const base = { limit: PAGE_SIZE, offset, ...opts };
  return entity === "items"
    ? queryItems(rows as ItemListDto[], base as Parameters<typeof queryItems>[1])
    : queryNpcs(rows as NpcListDto[], base as Parameters<typeof queryNpcs>[1]);
}

const inputClass =
  "rounded border border-zinc-300 bg-white px-2 py-1 font-mono text-xs text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200";

export function ListSearch(props: ListSearchProps) {
  const { entity, chronicle } = props;
  const basePath = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/${chronicle}/${entity}`;
  const [search, setSearch] = useState<string>("");
  const [rows, setRows] = useState<Row[]>(props.initialRows);
  const [total, setTotal] = useState(props.total);
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const sp = useMemo(() => new URLSearchParams(search), [search]);

  useEffect(() => {
    const sync = () => setSearch(window.location.search);
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  useEffect(() => {
    const parsed = parseParams(props, sp);
    if (!parsed.ok) {
      setError(parsed.error);
      setRows([]);
      setTotal(0);
      return;
    }
    setError(null);
    const hasQuery = [...sp.keys()].length > 0;
    if (!hasQuery) {
      setRows(props.initialRows);
      setTotal(props.total);
      setOffset(0);
      return;
    }
    let cancelled = false;
    setLoading(true);
    loadIndex(props.indexUrl)
      .then((all) => {
        if (cancelled) return;
        const result = runQuery(entity, all, parsed.offset, parsed.opts);
        setRows(result.data);
        setTotal(result.total);
        setOffset(parsed.offset);
      })
      .catch(() => !cancelled && setError("Could not load the search index."))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sp]);

  function navigate(next: URLSearchParams) {
    for (const [k, v] of [...next.entries()]) if (!v) next.delete(k);
    const qs = next.toString();
    window.history.pushState(null, "", qs ? `?${qs}` : window.location.pathname);
    setSearch(qs ? `?${qs}` : "");
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const next = new URLSearchParams();
    for (const [k, v] of new FormData(e.currentTarget).entries()) next.set(k, String(v));
    navigate(next);
  }

  function pageHref(newOffset: number) {
    const next = new URLSearchParams(sp);
    if (newOffset > 0) next.set("offset", String(newOffset));
    else next.delete("offset");
    const qs = next.toString();
    return qs ? `?${qs}` : basePath;
  }

  function onPage(e: React.MouseEvent<HTMLAnchorElement>, newOffset: number) {
    e.preventDefault();
    const next = new URLSearchParams(sp);
    next.set("offset", String(newOffset));
    navigate(next);
  }

  const v = (k: string) => sp.get(k) ?? "";

  return (
    <div className="flex flex-col gap-4" data-testid="list-search">
      <form key={search} onSubmit={onSubmit} className="flex flex-wrap items-end gap-3 rounded border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
        <label className="flex flex-col gap-1 text-xs">
          Search
          <input name="q" defaultValue={v("q")} placeholder="Name contains…" className={inputClass} />
        </label>
        {entity === "items" ? (
          <>
            <label className="flex flex-col gap-1 text-xs">
              Type
              <select name="type" defaultValue={v("type")} className={inputClass}>
                <option value="">Any</option>
                {props.itemTypes!.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs">
              Grade
              <select name="grade" defaultValue={v("grade")} className={inputClass}>
                <option value="">Any</option>
                {props.itemGrades!.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </label>
          </>
        ) : (
          <>
            <label className="flex flex-col gap-1 text-xs">
              Level from
              <input name="levelMin" inputMode="numeric" defaultValue={v("levelMin")} className={`${inputClass} w-20`} />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              to
              <input name="levelMax" inputMode="numeric" defaultValue={v("levelMax")} className={`${inputClass} w-20`} />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              Type
              <select name="npcType" defaultValue={v("npcType")} className={inputClass}>
                <option value="">Any</option>
                {props.npcTypes!.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
          </>
        )}
        <label className="flex flex-col gap-1 text-xs">
          Sort
          <select name="sort" defaultValue={v("sort")} className={inputClass}>
            <option value="">Default</option>
            {(entity === "items" ? ITEM_SORTS : NPC_SORTS).flatMap((f) => [
              <option key={f} value={f}>
                {f} ↑
              </option>,
              <option key={`-${f}`} value={`-${f}`}>
                {f} ↓
              </option>,
            ])}
          </select>
        </label>
        <button type="submit" className="rounded border border-zinc-800 bg-zinc-900 px-3 py-1 font-mono text-xs text-white dark:border-zinc-200 dark:bg-zinc-100 dark:text-zinc-900">
          Apply
        </button>
        <span className="ml-auto font-mono text-xs text-zinc-500" data-testid="list-total">
          {loading ? "Loading…" : `${total.toLocaleString("en-US")} total`}
        </span>
      </form>

      {error ? (
        <div className="rounded border border-red-300 bg-red-50 p-4 text-sm text-red-900">{error}</div>
      ) : rows.length === 0 ? (
        <div className="rounded border border-dashed border-zinc-300 bg-zinc-50 p-8 text-center text-sm text-zinc-500">No results match your filters.</div>
      ) : entity === "items" ? (
        <ItemsTable rows={rows as ItemListDto[]} basePath={basePath} />
      ) : (
        <NpcsTable basePath={`/${chronicle}/${entity}`} rows={rows as NpcListDto[]} />
      )}

      {!error && total > PAGE_SIZE && (
        <nav className="flex items-center justify-between font-mono text-xs" data-testid="list-pagination">
          {offset > 0 ? (
            <a href={pageHref(Math.max(0, offset - PAGE_SIZE))} onClick={(e) => onPage(e, Math.max(0, offset - PAGE_SIZE))}>
              ← Previous
            </a>
          ) : (
            <span />
          )}
          <span>
            {offset + 1}–{Math.min(offset + PAGE_SIZE, total)} of {total.toLocaleString("en-US")}
          </span>
          {offset + PAGE_SIZE < total ? (
            <a href={pageHref(offset + PAGE_SIZE)} onClick={(e) => onPage(e, offset + PAGE_SIZE)}>
              Next →
            </a>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}

function ItemsTable({ rows, basePath }: { rows: ItemListDto[]; basePath: string }) {
  return (
    <div className="overflow-x-auto rounded border border-zinc-200 dark:border-zinc-800">
      <table className="w-full text-sm" data-testid="list-table">
        <thead className="bg-zinc-50 text-left font-mono text-xs uppercase tracking-wide text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400">
          <tr>
            <th className="w-20 px-3 py-2 text-right">ID</th>
            <th className="px-3 py-2">Name</th>
            <th className="px-3 py-2">Type</th>
            <th className="px-3 py-2">Grade</th>
            <th className="px-3 py-2 text-right">Weight</th>
            <th className="px-3 py-2 text-right">Price</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((item) => (
            <tr key={item.id} className="border-t border-zinc-100 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900">
              <td className="px-3 py-2 text-right font-mono text-xs text-zinc-500 dark:text-zinc-400">{item.id}</td>
              <td className="px-3 py-2">
                <a href={`${basePath}/${item.id}`} title={item.name} className="flex items-center gap-3 text-zinc-900 hover:underline dark:text-zinc-100">
                  <ItemIcon iconFile={item.iconFile} name={item.name} />
                  <span>{item.name}</span>
                </a>
              </td>
              <td className="px-3 py-2 font-mono text-xs text-zinc-600 dark:text-zinc-400">{item.type}</td>
              <td className="px-3 py-2 font-mono text-xs uppercase text-zinc-600 dark:text-zinc-400">{item.grade}</td>
              <td className="px-3 py-2 text-right font-mono text-xs text-zinc-600 dark:text-zinc-400">{item.weight?.toLocaleString("en-US") ?? "—"}</td>
              <td className="px-3 py-2 text-right font-mono text-xs text-zinc-600 dark:text-zinc-400">{item.price?.toLocaleString("en-US") ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
