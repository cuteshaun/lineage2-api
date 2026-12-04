/**
 * Client island: the items / NPCs / monsters list pages.
 *
 * The default view (first page, no filters) is in the static HTML. Any
 * other URL (`?q=`, filters, `sort`, `offset`) is answered in the browser:
 * the island loads the static, content-hashed search index once (exactly
 * the list endpoint's rows) and runs the API's own parameter validation
 * and list query from `@l2api/core/query` over it. A given URL therefore
 * shows the same rows, totals and error messages as
 * `/api/{chronicle}/{entity}?<same params>`. The URL stays the state:
 * shareable, and back/forward work.
 */
import { useEffect, useState } from "react";
import type { ItemListDto, NpcListDto } from "@l2api/core/types";
import Link from "@/components/Link";
import { ItemFilters } from "@/components/explorer/ItemFilters";
import { ItemIcon } from "@/components/explorer/ItemIcon";
import { NpcFilters } from "@/components/explorer/NpcFilters";
import { NpcsTable } from "@/components/explorer/NpcsTable";
import { Pagination } from "@/components/explorer/Pagination";
import {
  PAGE_SIZE,
  isDefaultQuery,
  parseListQuery,
  runListQuery,
  toApiQuery,
  type ListEntity as Entity,
  type ListRow as Row,
} from "@/lib/list-search";

export { PAGE_SIZE };

export interface ListSearchProps {
  entity: Entity;
  chronicle: string;
  /** Static search index (content-hashed URL). */
  indexUrl: string;
  /** The default view: first page of the unfiltered list, and its total. */
  initialRows: Row[];
  total: number;
  /** Filter options: item types, or npcType values. */
  types: string[];
  /** Item grades (items only). */
  grades?: string[];
}

const TITLES: Record<Entity, string> = { items: "Items", npcs: "NPCs", monsters: "Monsters" };
const EMPTY: Record<Entity, string> = {
  items: "No items match your filters.",
  npcs: "No NPCs match your filters.",
  monsters: "No monsters match your filters.",
};

type View =
  | { ok: true; rows: Row[]; total: number; offset: number }
  | { ok: false; error: string };

const indexes = new Map<string, Promise<Row[]>>();
function loadIndex(url: string): Promise<Row[]> {
  let p = indexes.get(url);
  if (!p) {
    p = fetch(url).then(async (res) => {
      if (!res.ok) throw new Error(`search index: HTTP ${res.status}`);
      return ((await res.json()) as { data: Row[] }).data;
    });
    p.catch(() => indexes.delete(url));
    indexes.set(url, p);
  }
  return p;
}

export function ListSearch(props: ListSearchProps) {
  const { entity, chronicle } = props;
  const basePath = `/${chronicle}/${entity}`;
  const [search, setSearch] = useState("");
  const [view, setView] = useState<View>({ ok: true, rows: props.initialRows, total: props.total, offset: 0 });
  const [loading, setLoading] = useState(false);
  const sp = new URLSearchParams(search);

  // The URL is the state: read it after hydration and on back/forward.
  useEffect(() => {
    const sync = () => setSearch(window.location.search);
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  useEffect(() => {
    const qs = toApiQuery(entity, new URLSearchParams(search));
    const parsed = parseListQuery(entity, qs, props.types);
    if (!parsed.ok) {
      setView({ ok: false, error: parsed.error });
      return;
    }
    if (isDefaultQuery(qs)) {
      setView({ ok: true, rows: props.initialRows, total: props.total, offset: 0 });
      return;
    }
    let cancelled = false;
    setLoading(true);
    loadIndex(props.indexUrl)
      .then((all) => {
        if (cancelled) return;
        const result = runListQuery(entity, all, parsed.value);
        setView({ ok: true, rows: result.data, total: result.total, offset: parsed.value.offset });
      })
      .catch(() => {
        if (!cancelled) setView({ ok: false, error: "Could not load the search index. Please reload the page." });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      setLoading(false);
    };
    // Props are static for the page's lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  function navigate(next: URLSearchParams) {
    const qs = next.toString();
    window.history.pushState(null, "", qs ? `?${qs}` : window.location.pathname);
    setSearch(qs ? `?${qs}` : "");
    window.scrollTo(0, 0);
  }

  function goToOffset(offset: number) {
    const next = new URLSearchParams(sp);
    next.delete("offset");
    if (offset > 0) next.set("offset", String(offset));
    navigate(next);
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-baseline justify-between">
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100">{TITLES[entity]}</h1>
        {view.ok && (
          <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
            {view.total.toLocaleString("en-US")} total
          </span>
        )}
      </header>

      <div className="rounded border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
        {entity === "items" ? (
          <ItemFilters key={search} values={sp} onApply={navigate} types={props.types} grades={props.grades ?? []} />
        ) : (
          <NpcFilters key={search} values={sp} onApply={navigate} npcTypes={props.types} />
        )}
      </div>

      <div className={loading ? "opacity-50 transition-opacity" : undefined} aria-busy={loading}>
        {!view.ok ? (
          <ErrorBlock message={view.error} />
        ) : view.rows.length === 0 ? (
          <EmptyBlock message={EMPTY[entity]} />
        ) : entity === "items" ? (
          <ItemsTable basePath={basePath} rows={view.rows as ItemListDto[]} />
        ) : (
          <NpcsTable chronicle={chronicle} rows={view.rows as NpcListDto[]} />
        )}
      </div>

      {view.ok && (
        <Pagination
          basePath={basePath}
          searchParams={Object.fromEntries(sp)}
          total={view.total}
          limit={PAGE_SIZE}
          offset={view.offset}
          onNavigate={goToOffset}
        />
      )}
    </div>
  );
}

function ItemsTable({ basePath, rows }: { basePath: string; rows: ItemListDto[] }) {
  return (
    <div className="overflow-x-auto rounded border border-zinc-200 dark:border-zinc-800">
      <table className="w-full text-sm">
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
            <tr
              key={item.id}
              className="border-t border-zinc-100 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900"
            >
              <td className="px-3 py-2 text-right font-mono text-xs text-zinc-500 dark:text-zinc-400">{item.id}</td>
              <td className="px-3 py-2">
                <Link
                  href={`${basePath}/${item.id}`}
                  title={item.name}
                  className="flex items-center gap-3 text-zinc-900 hover:underline dark:text-zinc-100"
                >
                  <ItemIcon iconFile={item.iconFile} name={item.name} />
                  <span>{item.name}</span>
                </Link>
              </td>
              <td className="px-3 py-2 font-mono text-xs text-zinc-600 dark:text-zinc-400">{item.type}</td>
              <td className="px-3 py-2 font-mono text-xs uppercase text-zinc-600 dark:text-zinc-400">{item.grade}</td>
              <td className="px-3 py-2 text-right font-mono text-xs text-zinc-600 dark:text-zinc-400">
                {item.weight?.toLocaleString("en-US") ?? "—"}
              </td>
              <td className="px-3 py-2 text-right font-mono text-xs text-zinc-600 dark:text-zinc-400">
                {item.price?.toLocaleString("en-US") ?? "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EmptyBlock({ message }: { message: string }) {
  return (
    <div className="rounded border border-dashed border-zinc-300 bg-zinc-50 p-8 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
      {message}
    </div>
  );
}

function ErrorBlock({ message }: { message: string }) {
  return (
    <div className="rounded border border-red-300 bg-red-50 p-4 text-sm text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
      {message}
    </div>
  );
}
