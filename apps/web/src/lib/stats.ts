/**
 * The numbers on the landing, read from the data at build time. There are two
 * kinds, and they are not interchangeable:
 *
 *   - Public totals: how many entries a list of the API has. Copies of an NPC
 *     are merged there, and special ability versions of weapons are left out.
 *   - Raw counts: records of the dataset as the parsers wrote them. Only drops
 *     need one, because the API has no list of all drops.
 *
 * `pnpm build:site` compares the finished page with the API and the dataset
 * (scripts/check-site.mjs).
 */
import app from "@l2api/api";
import { loadDrops } from "@l2api/core";

const CHRONICLE = "interlude";

/** Entries of a public list, e.g. `items`. */
async function publicTotal(list: string): Promise<number> {
  const url = `/api/${CHRONICLE}/${list}?limit=1`;
  const res = await app.request(url);
  if (!res.ok) throw new Error(`build-time API request failed: ${url} -> ${res.status}`);
  return ((await res.json()) as { meta: { total: number } }).meta.total;
}

/** Drop and spoil rows of all NPC records. */
function rawDropRows(): number {
  let rows = 0;
  for (const { categories } of loadDrops(CHRONICLE)) for (const { drops } of categories) rows += drops.length;
  return rows;
}

export async function landingStats() {
  return {
    items: await publicTotal("items"),
    npcs: await publicTotal("npcs"),
    monsters: await publicTotal("monsters"),
    dropRows: rawDropRows(),
    quests: await publicTotal("quests"),
    locations: await publicTotal("locations"),
  };
}
