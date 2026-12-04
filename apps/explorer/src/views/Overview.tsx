import Link from "@/components/Link";

/** Entity totals shown on the overview cards (from the API at build time). */
export interface OverviewCounts {
  items: number;
  npcs: number;
  monsters: number;
  quests: number;
  classes: number;
  armorSets: number;
  hennas: number;
  locations: number;
}

export function OverviewView({
  chronicle,
  counts,
}: {
  chronicle: string;
  counts: OverviewCounts;
}) {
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
      count: counts.items,
    },
    {
      href: `/${chronicle}/npcs`,
      title: "NPCs",
      description:
        "Merchants, buffers, quest NPCs, teleporters, and other characters.",
      count: counts.npcs,
    },
    {
      href: `/${chronicle}/monsters`,
      title: "Monsters",
      description: "Monsters, raid bosses, grand bosses, minions, and chests.",
      count: counts.monsters,
    },
    {
      href: `/${chronicle}/quests`,
      title: "Quests",
      description: "Quest details, requirements, rewards, and related NPCs.",
      count: counts.quests,
    },
    {
      href: `/${chronicle}/classes`,
      title: "Classes",
      description: "Base classes, subclasses, skills, and spellbooks.",
      count: counts.classes,
    },
    {
      href: `/${chronicle}/armor-sets`,
      title: "Armor Sets",
      description: "Armor set parts, bonuses, grades, and linked items.",
      count: counts.armorSets,
    },
    {
      href: `/${chronicle}/hennas`,
      title: "Hennas",
      description: "Dye and henna data with class restrictions.",
      count: counts.hennas,
    },
    {
      href: `/${chronicle}/locations`,
      title: "Locations",
      description: "Towns, hunting zones, dungeons, and spawn regions.",
      count: counts.locations,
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
        {/* A div, not a p: it contains a paragraph (nested <p> is invalid HTML). */}
        <div className="max-w-2xl text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
          This knowledge base is built on top of the public Lineage 2 API.
Use it to browse game data, inspect linked entities, and see what you can build with the API. 
          <p className="mt-2">Example endpoint: {" "} </p>
          <code className="rounded bg-zinc-200 px-1 py-0.5 font-mono text-xs dark:bg-zinc-800">
            https://l2api.dev/api/interlude/items/235
          </code>{" "}
        </div>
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
                  {card.count.toLocaleString("en-US")}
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
