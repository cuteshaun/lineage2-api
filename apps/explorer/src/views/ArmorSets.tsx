import { ArmorSetCard } from "@/components/explorer/ArmorSetCard";
import type { ArmorSetDetailDto } from "@l2api/core/types";

export function ArmorSetsView({
  chronicle,
  sets,
}: {
  chronicle: string;
  sets: ArmorSetDetailDto[];
}) {
  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-baseline justify-between">
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
          Armor Sets
        </h1>
        <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
          {sets.length.toLocaleString("en-US")} total
        </span>
      </header>

      {sets.length === 0 ? (
        <EmptyBlock />
      ) : (
        <div className="flex flex-col divide-y divide-zinc-200 rounded border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-950">
          {sets.map((set) => (
            <div key={set.id} className="p-4">
              <ArmorSetCard chronicle={chronicle} set={set} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function EmptyBlock() {
  return (
    <div className="rounded border border-dashed border-zinc-300 bg-zinc-50 p-8 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
      No armor sets available.
    </div>
  );
}
