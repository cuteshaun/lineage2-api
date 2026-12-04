/**
 * What a list page URL shows, computed in the browser (ListSearch island)
 * with the API's own parameter validation and list query from
 * `@l2api/core/query`. Browser-safe. tests/explorer-search.test.ts checks it
 * against the API for a matrix of URLs.
 */
import {
  MONSTER_NPC_TYPE_MAP,
  parseItemListParams,
  parseNpcListParams,
  queryItems,
  queryNpcs,
  type ItemListOptions,
  type NpcListOptions,
  type ParamResult,
} from "@l2api/core/query";
import type { ItemListDto, NpcListDto } from "@l2api/core/types";

export type ListEntity = "items" | "npcs" | "monsters";
export type ListRow = ItemListDto | NpcListDto;

/** Rows per page, as the list pages always requested from the API. */
export const PAGE_SIZE = 50;

const FILTER_KEYS: Record<ListEntity, string[]> = {
  items: ["q", "type", "grade", "sort"],
  npcs: ["q", "npcType", "levelMin", "levelMax", "sort"],
  monsters: ["q", "npcType", "levelMin", "levelMax", "sort"],
};

/**
 * The API request a list page URL stands for: fixed limit, a lenient
 * `offset`, and the non-empty filter params (as the old server-rendered
 * pages built it).
 */
export function toApiQuery(entity: ListEntity, page: URLSearchParams): URLSearchParams {
  const qs = new URLSearchParams();
  qs.set("limit", String(PAGE_SIZE));
  const offset = Math.max(0, parseInt(page.get("offset") ?? "0", 10) || 0);
  if (offset > 0) qs.set("offset", String(offset));
  for (const key of FILTER_KEYS[entity]) {
    const v = page.get(key);
    if (v) qs.set(key, v);
  }
  return qs;
}

/** True when the query is the default view (first page, no filters). */
export const isDefaultQuery = (qs: URLSearchParams) => qs.toString() === `limit=${PAGE_SIZE}`;

/**
 * Validates like the API. `npcTypes` are the /meta/npc-types names (the
 * API's known npcType values); /monsters accepts monster types only.
 */
export function parseListQuery(
  entity: ListEntity,
  qs: URLSearchParams,
  npcTypes: string[]
): ParamResult<ItemListOptions | NpcListOptions> {
  if (entity === "items") return parseItemListParams(qs);
  const typeMap = entity === "monsters" ? MONSTER_NPC_TYPE_MAP : new Map(npcTypes.map((t) => [t.toLowerCase(), t]));
  return parseNpcListParams(qs, typeMap);
}

/** Filter, sort and paginate the search index rows. */
export function runListQuery(entity: ListEntity, rows: ListRow[], options: ItemListOptions | NpcListOptions) {
  return entity === "items"
    ? queryItems(rows as ItemListDto[], options as ItemListOptions)
    : queryNpcs(rows as NpcListDto[], options as NpcListOptions);
}
