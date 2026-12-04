/**
 * Client island: item drop/spoil sources with "Show more".
 *
 * The first page is in the static HTML. "Show more" loads the item's full
 * source list once from a static, content-hashed JSON artifact generated at
 * build time from the API — no runtime API request.
 */
import { useState } from "react";
import { ItemSourceTable } from "../../legacy/components/explorer/ItemSourceTable";
import type { ItemSourceEntryDto } from "@/lib/api/dto/drops";

export interface SourceTableProps {
  chronicle: string;
  initialSources: ItemSourceEntryDto[];
  total: number;
  pageSize: number;
  artifactUrl: string | null;
  emptyMessage: string;
}

export function SourceTable({ chronicle, initialSources, total, pageSize, artifactUrl, emptyMessage }: SourceTableProps) {
  const [sources, setSources] = useState(initialSources);
  const [all, setAll] = useState<ItemSourceEntryDto[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const hasMore = artifactUrl !== null && sources.length < total;

  async function loadMore() {
    setLoading(true);
    setFailed(false);
    try {
      let full = all;
      if (!full) {
        const res = await fetch(artifactUrl!);
        if (!res.ok) throw new Error(String(res.status));
        full = ((await res.json()) as { data: ItemSourceEntryDto[] }).data;
        setAll(full);
      }
      setSources(full.slice(0, sources.length + pageSize));
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <ItemSourceTable chronicle={chronicle} sources={sources} emptyMessage={emptyMessage} />
      {hasMore && (
        <button
          onClick={loadMore}
          disabled={loading}
          className="mt-3 w-full rounded border border-zinc-200 bg-zinc-50 px-4 py-2 font-mono text-xs text-zinc-600 transition-colors hover:border-zinc-300 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:bg-zinc-800"
        >
          {loading ? "Loading..." : failed ? "Could not load — retry" : `Show more (${sources.length} of ${total})`}
        </button>
      )}
    </div>
  );
}
