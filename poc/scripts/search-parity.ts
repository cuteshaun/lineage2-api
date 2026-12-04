/**
 * Parity check: browser-side search over the static index vs. the API.
 *
 * For a matrix of list queries, runs the island's `runQuery` (shared
 * list-query module over the list DTO rows shipped as the static index) and
 * compares page rows (ids, in order) and totals with the API response for the
 * same query string.
 *   tsx --tsconfig poc/api/tsconfig.json poc/scripts/search-parity.ts
 */
import app from "../api/src/app";
import { queryItems, queryNpcs, type SortSpec } from "../../src/lib/query/list-query";

type Row = { id: number; name: string; type: string; grade: string; level: number | null; npcType: string | null };
type ListBody = { data: Row[]; meta: { total: number; limit: number; offset: number } };

async function list(path: string): Promise<ListBody> {
  const res = await app.request(path);
  if (!res.ok) throw new Error(`${path} -> ${res.status}`);
  return (await res.json()) as ListBody;
}

async function all(path: string): Promise<Row[]> {
  const out: Row[] = [];
  for (let offset = 0; ; offset += 200) {
    const b = await list(`${path}?limit=200&offset=${offset}`);
    out.push(...b.data);
    if (out.length >= b.meta.total) return out;
  }
}

function sortSpec<F extends string>(raw: string | null): SortSpec<F> | null {
  if (!raw) return null;
  return raw.startsWith("-") ? { field: raw.slice(1) as F, direction: "desc" } : { field: raw as F, direction: "asc" };
}

async function main() {
  const C = "/api/interlude";
  const indexes = { items: await all(`${C}/items`), npcs: await all(`${C}/npcs`), monsters: await all(`${C}/monsters`) };
  const npcTypes = ((await (await app.request(`${C}/meta/npc-types`)).json()) as { data: { name: string; isMonster: boolean }[] }).data;

  const qs = [null, "a", "sword", "of", "dragon", " Blue ", "zzz-none"];
  const offsets = [0, 50, 150];
  let checks = 0;
  const failures: string[] = [];

  const compare = (label: string, api: ListBody, local: { data: Row[]; total: number }) => {
    checks++;
    const a = api.data.map((r) => r.id).join(",");
    const b = local.data.map((r) => r.id).join(",");
    if (a !== b || api.meta.total !== local.total) failures.push(`${label}: api total=${api.meta.total} local total=${local.total}${a !== b ? " (rows differ)" : ""}`);
  };

  for (const q of qs)
    for (const type of [null, "weapon", "armor", "etcitem"])
      for (const grade of [null, "none", "c", "s"])
        for (const sort of [null, "name", "-name", "grade", "-grade", "id", "-id"])
          for (const offset of offsets) {
            const p = new URLSearchParams();
            if (q) p.set("q", q);
            if (type) p.set("type", type);
            if (grade) p.set("grade", grade);
            if (sort) p.set("sort", sort);
            if (offset) p.set("offset", String(offset));
            const api = await list(`${C}/items?${p}`);
            compare(`items?${p}`, api, queryItems(indexes.items, { limit: 50, offset, q, type, grade, sort: sortSpec(sort) }));
          }

  for (const entity of ["npcs", "monsters"] as const) {
    const types = npcTypes.filter((t) => entity === "npcs" || t.isMonster).map((t) => t.name);
    for (const q of qs)
      for (const [levelMin, levelMax] of [[null, null], [20, 25], [null, 10], [70, null]] as const)
        for (const npcType of [null, ...types.slice(0, 4)])
          for (const sort of [null, "name", "-name", "level", "-level", "id", "-id"])
            for (const offset of offsets) {
              const p = new URLSearchParams();
              if (q) p.set("q", q);
              if (levelMin !== null) p.set("levelMin", String(levelMin));
              if (levelMax !== null) p.set("levelMax", String(levelMax));
              if (npcType) p.set("npcType", npcType);
              if (sort) p.set("sort", sort);
              if (offset) p.set("offset", String(offset));
              const api = await list(`${C}/${entity}?${p}`);
              compare(`${entity}?${p}`, api, queryNpcs(indexes[entity], { limit: 50, offset, q, levelMin, levelMax, npcType, sort: sortSpec(sort) }));
            }
  }

  console.log(`parity checks: ${checks}, failures: ${failures.length}`);
  for (const f of failures.slice(0, 10)) console.log("  FAIL", f);
  if (failures.length) process.exitCode = 1;
}

main();
