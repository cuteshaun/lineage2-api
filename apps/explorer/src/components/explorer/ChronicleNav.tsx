import Link from "@/components/Link";
import type { Chronicle } from "@l2api/core/types";

export type ChronicleSection =
  | "items"
  | "npcs"
  | "monsters"
  | "armor-sets"
  | "classes"
  | "quests"
  | "hennas"
  | "locations";

/** Static site header. The overview page hides the section links (`overview`). */
export function ChronicleNav({
  chronicle,
  section,
  overview = false,
}: {
  chronicle: Chronicle;
  section?: ChronicleSection;
  overview?: boolean;
}) {
  const links: Array<{ href: string; label: string; key: ChronicleSection }> = [
    { href: `/${chronicle}/items`, label: "Items", key: "items" },
    { href: `/${chronicle}/npcs`, label: "NPCs", key: "npcs" },
    { href: `/${chronicle}/monsters`, label: "Monsters", key: "monsters" },
    { href: `/${chronicle}/quests`, label: "Quests", key: "quests" },
    { href: `/${chronicle}/classes`, label: "Classes", key: "classes" },
    {
      href: `/${chronicle}/armor-sets`,
      label: "Armor Sets",
      key: "armor-sets",
    },
    { href: `/${chronicle}/hennas`, label: "Hennas", key: "hennas" },
    { href: `/${chronicle}/locations`, label: "Locations", key: "locations" },
  ];

  return (
    <header className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-black">
      <div className="mx-auto flex max-w-6xl items-center gap-6 px-6 py-4">
        <Link
          href={`/${chronicle}`}
          className="font-mono text-sm uppercase tracking-widest text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          lineage2-api
        </Link>
        {!overview && (
          <nav className="flex gap-4 text-sm">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={
                  section === link.key
                    ? "font-semibold text-zinc-900 dark:text-zinc-100"
                    : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                }
              >
                {link.label}
              </Link>
            ))}
          </nav>
        )}
        <nav className="ml-auto flex gap-4 text-sm">
          <a
            href="https://l2api.dev/"
            className="text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
          >
            API Home
          </a>
          <a
            href="https://docs.l2api.dev/"
            className="text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
          >
            Docs
          </a>
          <a
            href="https://github.com/cuteshaun/lineage2-api"
            className="text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
          >
            GitHub
          </a>
        </nav>
      </div>
    </header>
  );
}
