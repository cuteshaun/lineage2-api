/**
 * Everything the static build needs to know up front, read once from the
 * API app in-process (server-only; never import from islands):
 *   - which pages exist, including SA weapon variants and the NPC/monster
 *     alias ids the API also answers for;
 *   - canonical URLs (monsters under /monsters, aliases → their canonical
 *     entity), installed for links rendered during the build;
 *   - static artifacts: search indexes and full "Show more" source lists.
 */
import { createHash } from "node:crypto";
import type { ClassListDto, HennaSummaryDto, ItemListDto, ItemSourceEntryDto, NpcListDto, QuestListDto } from "@l2api/core/types";
import { apiGet, apiGetAll } from "./api";

export const CHRONICLE = "interlude";
const C = `/api/${CHRONICLE}`;
const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

// --- Entities ----------------------------------------------------------------

export const itemRows = await apiGetAll<ItemListDto>(`${C}/items`);
export const npcRows = await apiGetAll<NpcListDto>(`${C}/npcs`);
export const monsterRows = await apiGetAll<NpcListDto>(`${C}/monsters`);
const monsterIds = new Set(monsterRows.map((m) => m.id));
export const nonMonsterNpcRows = npcRows.filter((n) => !monsterIds.has(n.id));
export const questRows = await apiGet<QuestListDto[]>(`${C}/quests`);
export const classRows = await apiGet<ClassListDto[]>(`${C}/classes`);
export const hennaRows = await apiGet<HennaSummaryDto[]>(`${C}/hennas`);

// SA weapon variants have their own detail pages but are not in the /items
// list; the API exposes them as `specialAbilityOptions` of the base weapon.
const saVariants: { itemId: number; name: string }[] = [];
for (const w of itemRows.filter((r) => r.type === "weapon")) {
  const d = await apiGet<{ specialAbilityOptions?: { itemId: number; name: string }[] }>(`${C}/items/${w.id}`);
  saVariants.push(...(d.specialAbilityOptions ?? []));
}
export const itemPageIds: number[] = [...itemRows.map((r) => r.id), ...saVariants.map((v) => v.itemId)];

// NPCs whose /shop lists anything (the API omits empty buyList/exchanges).
const shops = await Promise.all(
  nonMonsterNpcRows.map((n) => apiGet<{ buyList?: unknown[]; exchanges?: unknown[] }>(`${C}/npcs/${n.id}/shop`))
);
export const shopNpcIds = nonMonsterNpcRows
  .filter((_, i) => (shops[i].buyList?.length ?? 0) > 0 || (shops[i].exchanges?.length ?? 0) > 0)
  .map((n) => n.id);

// --- Page titles -------------------------------------------------------------

/** "Lector (Grocer)": an NPC's name and title. */
export const npcLabel = (n: { name: string; title?: string | null }) => (n.title ? `${n.name} (${n.title})` : n.name);

function shared(names: string[]): Set<string> {
  const seen = new Set<string>();
  const dup = new Set<string>();
  for (const n of names) (seen.has(n) ? dup : seen).add(n);
  return dup;
}

/**
 * Names that several pages of one kind share (quest items, servitor levels,
 * quest variants): those page titles add a disambiguator so titles stay unique.
 */
export const sharedNames = {
  items: shared([...itemRows.map((r) => r.name), ...saVariants.map((v) => v.name)]),
  npcs: shared(nonMonsterNpcRows.map(npcLabel)),
  quests: shared(questRows.map((q) => q.name)),
};

// --- Canonical URLs and legacy aliases ---------------------------------------

// Raw NPC/monster ids merged by (name, level) still answer on the detail
// endpoints with their canonical entity; their URLs become redirect stubs.
const canonicalNpcIds = new Set(npcRows.map((r) => r.id));
const npcAliases = new Map<number, number>();
for (const r of await apiGetAll<{ id: number }>(`${C}/raw/npcs`)) {
  if (!canonicalNpcIds.has(r.id)) npcAliases.set(r.id, (await apiGet<{ id: number }>(`${C}/npcs/${r.id}`)).id);
}
const monsterAliases = new Map<number, number>();
for (const r of await apiGetAll<{ id: number }>(`${C}/raw/monsters`)) {
  if (!monsterIds.has(r.id)) monsterAliases.set(r.id, (await apiGet<{ id: number }>(`${C}/monsters/${r.id}`)).id);
}

/** Canonical explorer path of any NPC id the API answers for. */
export function canonicalNpcPath(id: number): string {
  const c = npcAliases.get(id) ?? id;
  return monsterIds.has(c) ? `/${CHRONICLE}/monsters/${c}` : `/${CHRONICLE}/npcs/${c}`;
}

globalThis.__l2CanonicalPath = (path: string) => {
  let m = /^\/[a-z]+\/npcs\/(\d+)$/.exec(path);
  if (m) return canonicalNpcPath(Number(m[1]));
  m = /^\/[a-z]+\/monsters\/(\d+)$/.exec(path);
  if (m && monsterAliases.has(Number(m[1]))) return `/${CHRONICLE}/monsters/${monsterAliases.get(Number(m[1]))}`;
  return path;
};

/**
 * Alias URLs → canonical paths, served as static redirect stubs.
 * `/npcs/{canonical monster id}` is a platform redirect instead (routes.json).
 */
export const aliasRedirects = {
  npcs: new Map([...npcAliases.keys()].map((id) => [id, canonicalNpcPath(id)])),
  monsters: new Map([...monsterAliases].map(([id, c]) => [id, `/${CHRONICLE}/monsters/${c}`])),
};

// --- Static artifacts --------------------------------------------------------

function artifact(json: string, dir: string, stem: string) {
  const name = `${stem}.${createHash("sha256").update(json).digest("hex").slice(0, 10)}`;
  return { json, name, url: `${BASE}/${dir}/${name}.json` };
}

/** Search indexes: exactly the list endpoints' rows. */
export const searchIndexes = {
  items: artifact(JSON.stringify({ data: itemRows }), `search/${CHRONICLE}`, "items"),
  npcs: artifact(JSON.stringify({ data: npcRows }), `search/${CHRONICLE}`, "npcs"),
  monsters: artifact(JSON.stringify({ data: monsterRows }), `search/${CHRONICLE}`, "monsters"),
};

/** Sources shown in an item page; longer lists load the rest on demand. */
export const SOURCE_PAGE_SIZE = 25;
export type SourceKind = "dropped-by" | "spoiled-by";

/** Full source lists of the items that have more than one page of them. */
export const sourceArtifacts = new Map<string, ReturnType<typeof artifact> & { itemId: number }>();
for (const id of itemPageIds) {
  for (const kind of ["dropped-by", "spoiled-by"] as const) {
    const all = await apiGetAll<ItemSourceEntryDto>(`${C}/items/${id}/${kind}`);
    if (all.length <= SOURCE_PAGE_SIZE) continue;
    const a = artifact(JSON.stringify({ data: all }), `data/${CHRONICLE}/items/${id}`, kind);
    sourceArtifacts.set(`${id}/${kind}`, { ...a, itemId: id });
  }
}

export function sourcesUrl(itemId: number, kind: SourceKind): string | null {
  return sourceArtifacts.get(`${itemId}/${kind}`)?.url ?? null;
}
