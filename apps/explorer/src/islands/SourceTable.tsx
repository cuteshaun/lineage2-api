/**
 * Client island: an item's drop or spoil sources with "Show more".
 *
 * The first page is in the static HTML. The first "Show more" loads the
 * item's full source list once, from a static content-hashed JSON file
 * generated from the API at build time (no runtime API request); each click
 * then reveals one more page, as before.
 */
import { useState } from "react";
import type { ItemSourceEntryDto } from "@l2api/core/types";
import { ItemSourceTable } from "@/components/explorer/ItemSourceTable";

export function SourceTable({
  chronicle,
  initialSources,
  total,
  pageSize,
  sourcesUrl,
  emptyMessage,
}: {
  chronicle: string;
  initialSources: ItemSourceEntryDto[];
  total: number;
  pageSize: number;
  /** Static JSON with every source: `{ data: ItemSourceEntryDto[] }`. */
  sourcesUrl: string;
  emptyMessage: string;
}) {
  const [sources, setSources] = useState(initialSources);
  const [all, setAll] = useState<ItemSourceEntryDto[] | null>(null);
  const [loading, setLoading] = useState(false);

  const hasMore = sources.length < total;

  async function loadMore() {
    setLoading(true);
    try {
      let full = all;
      if (!full) {
        const res = await fetch(sourcesUrl);
        if (!res.ok) return;
        full = ((await res.json()) as { data: ItemSourceEntryDto[] }).data;
        setAll(full);
      }
      setSources(full.slice(0, sources.length + pageSize));
    } catch {
      // Keep the button; the next click retries.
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
          {loading ? "Loading..." : `Show more (${sources.length} of ${total})`}
        </button>
      )}
    </div>
  );
}
