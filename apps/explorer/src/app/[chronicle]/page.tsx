import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { isChronicle } from "@/lib/chronicles";
import { apiFetchList } from "@/lib/api/client";
import type { NameCount, NpcTypeSummary } from "@/lib/data/indexes";

// On-demand ISR: no params prerendered at build (pages dogfood the HTTP
// API, unreachable at build time — see lib/api/client.ts); each path is
// generated on first request and cached until the next deploy.
export async function generateStaticParams() {
  return [];
}

export default async function ChronicleHome({
  params,
}: {
  params: Promise<{ chronicle: string }>;
}) {
  const { chronicle } = await params;
  if (!isChronicle(chronicle)) notFound();

  const [
    itemTypes,
    npcTypes,
    quests,
    classes,
    armorSets,
    hennas,
    locations,
  ] = await Promise.all([
    apiFetchList<NameCount>(`/api/${chronicle}/meta/item-types`),
    apiFetchList<NpcTypeSummary>(`/api/${chronicle}/meta/npc-types`),
    apiFetchList<unknown>(`/api/${chronicle}/quests?limit=1`),
    apiFetchList<unknown>(`/api/${chronicle}/classes?limit=1`),
    apiFetchList<unknown>(`/api/${chronicle}/armor-sets?limit=1`),
    apiFetchList<unknown>(`/api/${chronicle}/hennas?limit=1`),
    apiFetchList<unknown>(`/api/${chronicle}/locations?limit=1`),
  ]);

  // Throw on failure: under ISR a degraded render (missing counts) would
  // be cached until the next deploy; a failed generation is not cached
  // and is retried on the next request.
  if (!itemTypes.ok) throw new Error(itemTypes.error);
  if (!npcTypes.ok) throw new Error(npcTypes.error);
  if (!quests.ok) throw new Error(quests.error);
  if (!classes.ok) throw new Error(classes.error);
  if (!armorSets.ok) throw new Error(armorSets.error);
  if (!hennas.ok) throw new Error(hennas.error);
  if (!locations.ok) throw new Error(locations.error);

  const itemCount = itemTypes.data.reduce((sum, t) => sum + t.count, 0);
  const npcCount = npcTypes.data.reduce((sum, t) => sum + t.count, 0);
  const monsterCount = npcTypes.data
    .filter((t) => t.isMonster)
    .reduce((sum, t) => sum + t.count, 0);
  const questCount = quests.meta.total;
  const classCount = classes.meta.total;
  const armorSetCount = armorSets.meta.total;
  const hennaCount = hennas.meta.total;
  const locationCount = locations.meta.total;

  const chronicleLabel =
    chronicle.charAt(0).toUpperCase() + chronicle.slice(1);

  const cards: Array<{
    href: string;
    title: string;
    description: string;
    count: number | null;
  }> = [
    {
      href: `/${chronicle}/items`,
      title: "Items",
      description: "Weapons, armor, consumables, recipes, and more.",
      count: itemCount,
    },
    {
      href: `/${chronicle}/npcs`,
      title: "NPCs",
      description:
        "Merchants, buffers, quest NPCs, teleporters, and other characters.",
      count: npcCount,
    },
    {
      href: `/${chronicle}/monsters`,
      title: "Monsters",
      description: "Monsters, raid bosses, grand bosses, minions, and chests.",
      count: monsterCount,
    },
    {
      href: `/${chronicle}/quests`,
      title: "Quests",
      description: "Quest details, requirements, rewards, and related NPCs.",
      count: questCount,
    },
    {
      href: `/${chronicle}/classes`,
      title: "Classes",
      description: "Base classes, subclasses, skills, and spellbooks.",
      count: classCount,
    },
    {
      href: `/${chronicle}/armor-sets`,
      title: "Armor Sets",
      description: "Armor set parts, bonuses, grades, and linked items.",
      count: armorSetCount,
    },
    {
      href: `/${chronicle}/hennas`,
      title: "Hennas",
      description: "Dye and henna data with class restrictions.",
      count: hennaCount,
    },
    {
      href: `/${chronicle}/locations`,
      title: "Locations",
      description: "Towns, hunting zones, dungeons, and spawn regions.",
      count: locationCount,
    },
  ];

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-3">
        <p className="font-mono text-xs uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
          Data Explorer
        </p>
        <h1 className="text-3xl font-semibold text-zinc-900 dark:text-zinc-100">
          {chronicleLabel} knowledge base
        </h1>
        <p className="max-w-2xl text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
          This knowledge base is built on top of the public Lineage 2 API.
Use it to browse game data, inspect linked entities, and see what you can build with the API. 
          <p className="mt-2">Example endpoint: {" "} </p>
          <code className="rounded bg-zinc-200 px-1 py-0.5 font-mono text-xs dark:bg-zinc-800">
            https://l2api.dev/api/interlude/items/235
          </code>{" "}
        </p>
      </header>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => (
          <Link
            key={card.href}
            href={card.href}
            className="flex flex-col gap-2 rounded border border-zinc-200 bg-white p-5 transition-colors hover:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-zinc-600"
          >
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                {card.title}
              </h2>
              {card.count !== null && (
                <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                  {card.count.toLocaleString()}
                </span>
              )}
            </div>
            <p className="text-base text-zinc-600 dark:text-zinc-400">
              {card.description}
            </p>
            <span className="mt-1 font-mono text-xs text-zinc-600 dark:text-zinc-400">
              {card.href.replace(`/${chronicle}`, "")} →
            </span>
          </Link>
        ))}
      </section>
    </div>
  );
}
