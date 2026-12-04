/**
 * Build-time data for the static explorer (server-only).
 *
 * Everything comes from the Hono API in-process (`apiGet` → `app.request`),
 * i.e. from exactly the responses public clients get. Nothing here reads the
 * dataset files directly.
 *
 * BENCH_SAMPLE=1000 builds a stratified ~1,000-page sample that always
 * includes the heaviest known pages; unset (or "all") builds everything.
 */
import { createHash } from "node:crypto";
import { apiGet } from "../shims/api-client";
import { isMonsterNpcType } from "@/lib/query/list-query";
import type { ItemListDto } from "@/lib/api/dto/item";
import type { NpcListDto } from "@/lib/api/dto/npc";
import type { ItemSourceEntryDto } from "@/lib/api/dto/drops";

export const CHRONICLE = "interlude";
const C = `/api/${CHRONICLE}`;
const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

type ListBody<T> = { data: T[]; meta: { total: number; limit: number; offset: number } };

async function listAll<T>(path: string): Promise<T[]> {
  const out: T[] = [];
  for (let offset = 0; ; offset += 200) {
    const sep = path.includes("?") ? "&" : "?";
    const body = await apiGet<ListBody<T>>(`${path}${sep}limit=200&offset=${offset}`);
    out.push(...body.data);
    if (out.length >= body.meta.total || body.data.length === 0) return out;
  }
}

function hash(json: string): string {
  return createHash("sha256").update(json).digest("hex").slice(0, 10);
}

// --- Entity lists (the same rows the list endpoints return) ---------------

export const itemRows = await listAll<ItemListDto>(`${C}/items`);
export const npcRows = await listAll<NpcListDto>(`${C}/npcs`);
export const monsterRows = await listAll<NpcListDto>(`${C}/monsters`);
const monsterIds = new Set(monsterRows.map((m) => m.id));
export const nonMonsterNpcRows = npcRows.filter((n) => !monsterIds.has(n.id));

// SA weapon variants have their own detail pages but are not in the /items
// list; the API exposes them as `specialAbilityOptions` of the base weapon.
type ItemMeta = { id: number; name: string; type: string; grade: string };
export const saVariantRows: ItemMeta[] = [];
for (const w of itemRows.filter((r) => r.type === "weapon")) {
  const d = await apiGet<{ data: { specialAbilityOptions?: { itemId: number; name: string }[] } }>(`${C}/items/${w.id}`);
  for (const v of d.data.specialAbilityOptions ?? []) saVariantRows.push({ id: v.itemId, name: v.name, type: w.type, grade: w.grade });
}

// Non-canonical NPC/monster ids (raw rows merged by (name, level)) still
// answer on the detail endpoints with the canonical entity. They become
// redirects; internal links point straight at the canonical URL.
const cleanedNpcIds = new Set(npcRows.map((r) => r.id));
export const npcAliases = new Map<number, number>();
for (const r of await listAll<{ id: number }>(`${C}/raw/npcs`)) {
  if (cleanedNpcIds.has(r.id)) continue;
  npcAliases.set(r.id, (await apiGet<{ data: { id: number } }>(`${C}/npcs/${r.id}`)).data.id);
}
export const monsterAliases = new Map<number, number>();
for (const r of await listAll<{ id: number }>(`${C}/raw/monsters`)) {
  if (monsterIds.has(r.id)) continue;
  monsterAliases.set(r.id, (await apiGet<{ data: { id: number } }>(`${C}/monsters/${r.id}`)).data.id);
}

/** Canonical explorer path of any NPC id the API answers for. */
export function canonicalNpcPath(id: number): string {
  const c = npcAliases.get(id) ?? id;
  return monsterIds.has(c) ? `/${CHRONICLE}/monsters/${c}` : `/${CHRONICLE}/npcs/${c}`;
}

type QuestRow = { id: number; name: string; levelMin: number | null };
type ClassRow = { id: number; name: string; race: string | null; professionLevel: number | null };
export const questRows = (await apiGet<{ data: QuestRow[] }>(`${C}/quests`)).data;
export const classRows = (await apiGet<{ data: ClassRow[] }>(`${C}/classes`)).data;

export const byId = {
  items: new Map<number, ItemMeta>([...itemRows, ...saVariantRows].map((r) => [r.id, r])),
  npcs: new Map(npcRows.map((r) => [r.id, r])),
  monsters: new Map(monsterRows.map((r) => [r.id, r])),
  quests: new Map(questRows.map((r) => [r.id, r])),
  classes: new Map(classRows.map((r) => [r.id, r])),
};

// NPCs whose /shop endpoint lists anything (buylists or multisells).
async function hasShop(id: number): Promise<boolean> {
  try {
    const body = await apiGet<{ data: Record<string, unknown> }>(`${C}/npcs/${id}/shop`);
    return Object.values(body.data).some((v) => Array.isArray(v) && v.length > 0);
  } catch {
    return false;
  }
}
const shopFlags = await Promise.all(nonMonsterNpcRows.map((n) => hasShop(n.id)));
export const shopNpcIds = nonMonsterNpcRows.filter((_, i) => shopFlags[i]).map((n) => n.id);

// Canonical links: monsters live under /monsters/{id}; alias ids resolve to
// their canonical entity.
globalThis.__l2CanonicalPath = (path: string) => {
  let m = /^\/[a-z]+\/npcs\/(\d+)$/.exec(path);
  if (m) return canonicalNpcPath(Number(m[1]));
  m = /^\/[a-z]+\/monsters\/(\d+)$/.exec(path);
  if (m && monsterAliases.has(Number(m[1]))) return `/${CHRONICLE}/monsters/${monsterAliases.get(Number(m[1]))}`;
  return path;
};

// Legacy URLs that must keep working: every NPC/monster alias id the API
// answers for. (`/npcs/{canonical monster id}` → `/monsters/{id}` keeps the
// id, so it is one compressed platform redirect rule, not stub pages.)
export const redirects = {
  npcs: new Map<number, string>([...npcAliases.keys()].map((id) => [id, canonicalNpcPath(id)] as [number, string])),
  monsters: new Map<number, string>([...monsterAliases].map(([id, c]) => [id, `/${CHRONICLE}/monsters/${c}`])),
};

// --- Page selection ---------------------------------------------------------

const SAMPLE = process.env.BENCH_SAMPLE && process.env.BENCH_SAMPLE !== "all" ? Number(process.env.BENCH_SAMPLE) : null;
/** Redirect stubs only in full builds, so the sample measures real pages. */
export const includeRedirectStubs = SAMPLE === null;

/** Forced heavy ids first, then an even stride over the rest, up to `n`. */
function pick(ids: number[], n: number, forced: number[]): number[] {
  if (SAMPLE === null) return ids;
  const set = new Set(forced.filter((id) => ids.includes(id)));
  const rest = ids.filter((id) => !set.has(id));
  const step = rest.length / Math.max(1, n - set.size);
  for (let i = 0; set.size < n && i < rest.length; i += step) set.add(rest[Math.floor(i)]);
  return [...set];
}

// Shares of a 1,000-page sample, proportional to the real population, with
// the heaviest pages measured on the live explorer always included.
export const pages = {
  items: pick([...itemRows, ...saVariantRows].map((r) => r.id), 620, [5575, 1459, 1458, 57, 729, 235, 1, 101, 4681]),
  monsters: pick(monsterRows.map((r) => r.id), 180, [20034, 18119, 21470, 20001, 29001]),
  npcs: pick(nonMonsterNpcRows.map((r) => r.id), 130, [31075, 31126, 30298, 30001, 30097]),
  shops: pick(shopNpcIds, 25, [31075, 30001, 30097]),
  quests: pick(questRows.map((r) => r.id), 25, [214, 217, 348, 1, 11]),
  classes: pick(classRows.map((r) => r.id), 10, [2, 16, 13, 0]),
};

// --- Search indexes (static, content-hashed) ---------------------------------

function artifact(json: string, stem: string) {
  const name = `${stem}.${hash(json)}`;
  return { json, name, url: `${BASE}/search/${CHRONICLE}/${name}.json` };
}

export const searchIndexes = {
  items: artifact(JSON.stringify({ data: itemRows }), "items"),
  npcs: artifact(JSON.stringify({ data: npcRows }), "npcs"),
  monsters: artifact(JSON.stringify({ data: monsterRows }), "monsters"),
};

// --- Relationship artifacts: full source lists behind "Show more" ------------

export const SOURCE_PAGE_SIZE = 25;
type SourceKind = "dropped-by" | "spoiled-by";

/** Full list of one item's sources via the paginated API (limit 200). */
async function allSources(itemId: number, kind: SourceKind): Promise<ItemSourceEntryDto[]> {
  return listAll<ItemSourceEntryDto>(`${C}/items/${itemId}/${kind}`);
}

export const sourceArtifacts = new Map<string, { json: string; name: string; url: string; itemId: number; kind: SourceKind }>();
for (const itemId of pages.items) {
  for (const kind of ["dropped-by", "spoiled-by"] as const) {
    const first = await apiGet<ListBody<ItemSourceEntryDto>>(`${C}/items/${itemId}/${kind}?limit=1`);
    const total = first.meta.total;
    if (total <= SOURCE_PAGE_SIZE) continue;
    const json = JSON.stringify({ data: await allSources(itemId, kind) });
    const name = `${kind}.${hash(json)}`;
    sourceArtifacts.set(`${C}/items/${itemId}/${kind}`, {
      json,
      name,
      itemId,
      kind,
      url: `${BASE}/data/${CHRONICLE}/items/${itemId}/${name}.json`,
    });
  }
}

/** Static URL for a legacy "Show more" fetchUrl, or null when everything fits on one page. */
export function sourcesArtifactUrl(fetchUrl: string): string | null {
  return sourceArtifacts.get(fetchUrl)?.url ?? null;
}

export { isMonsterNpcType };
