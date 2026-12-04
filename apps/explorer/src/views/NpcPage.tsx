import Link from "@/components/Link";
import { NpcDetails, type NpcShopSummary } from "@/components/explorer/NpcDetails";
import type { Chronicle, EnrichedSpawnDto, NpcDetailDto, NpcDropsDto } from "@l2api/core/types";

/** NPC and monster detail pages: back link + the shared NPC details. */
export function NpcPageView({
  chronicle,
  kind,
  npc,
  drops,
  spawns,
  shop,
}: {
  chronicle: Chronicle;
  kind: "npc" | "monster";
  npc: NpcDetailDto;
  drops: NpcDropsDto | null;
  spawns: EnrichedSpawnDto[] | null;
  shop?: NpcShopSummary | null;
}) {
  return (
    <div className="flex flex-col gap-6">
      <Link
        href={`/${chronicle}/${kind === "monster" ? "monsters" : "npcs"}`}
        className="font-mono text-xs uppercase tracking-wide text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
      >
        {kind === "monster" ? "← All monsters" : "← All NPCs"}
      </Link>
      <NpcDetails
        chronicle={chronicle}
        npc={npc}
        drops={drops}
        spawns={spawns}
        shop={shop}
        kind={kind}
      />
    </div>
  );
}
