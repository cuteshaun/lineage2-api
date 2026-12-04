import { describe, expect, it } from "vitest";
import app from "@l2api/api";
import {
  isDefaultQuery,
  parseListQuery,
  runListQuery,
  toApiQuery,
  type ListEntity,
  type ListRow,
} from "../apps/explorer/src/lib/list-search";

// The static explorer answers list URLs in the browser over static search
// indexes (exactly the list endpoints' rows). For every URL here it must
// show what the API returns for the same request: rows, total and errors.

async function all(entity: ListEntity): Promise<ListRow[]> {
  const out: ListRow[] = [];
  for (let offset = 0; ; offset += 200) {
    const body = (await (await app.request(`/api/interlude/${entity}?limit=200&offset=${offset}`)).json()) as {
      data: ListRow[];
      meta: { total: number };
    };
    out.push(...body.data);
    if (out.length >= body.meta.total) return out;
  }
}

const CASES: Record<ListEntity, string[]> = {
  items: [
    "",
    "q=sword",
    "q=%20SWORD%20&grade=C",
    "type=weapon&sort=-grade",
    "type=Armor&grade=s&sort=name",
    "sort=-name&offset=50",
    "sort=grade&offset=8750",
    "q=adena&sort=-id",
    "q=zzzz",
    "offset=abc",
    "offset=-50",
    "offset=999999",
    "type=bogus",
    "grade=x",
    "sort=price",
    "sort=-",
  ],
  npcs: [
    "",
    "q=gremlin",
    "npcType=merchant&sort=name",
    "npcType=Monster&levelMin=20&levelMax=25&sort=-level",
    "levelMin=80&sort=level&offset=50",
    "q=guard&sort=-name&offset=100",
    "levelMin=abc",
    "levelMin=30&levelMax=20",
    "npcType=bogus",
    "sort=hp",
  ],
  monsters: [
    "",
    "npcType=RaidBoss&sort=level",
    "npcType=grandboss",
    "q=ant&sort=-level",
    "levelMax=10&sort=-id&offset=50",
    "npcType=Merchant",
    "levelMax=1.5",
  ],
};

const NPC_TYPES = async () =>
  ((await (await app.request("/api/interlude/meta/npc-types")).json()) as { data: { name: string }[] }).data.map(
    (t) => t.name
  );

describe("explorer list search matches the API", () => {
  for (const entity of Object.keys(CASES) as ListEntity[]) {
    it(entity, async () => {
      const [rows, npcTypes] = await Promise.all([all(entity), NPC_TYPES()]);
      for (const page of CASES[entity]) {
        const qs = toApiQuery(entity, new URLSearchParams(page));
        const res = await app.request(`/api/interlude/${entity}?${qs}`);
        const api = (await res.json()) as { data?: ListRow[]; meta?: { total: number; offset: number }; error?: string };
        const parsed = parseListQuery(entity, qs, npcTypes);
        if (!parsed.ok) {
          expect({ page, status: 400, error: parsed.error }).toEqual({ page, status: res.status, error: api.error });
          continue;
        }
        expect(res.status, page).toBe(200);
        const result = runListQuery(entity, rows, parsed.value);
        expect({ page, total: result.total, offset: parsed.value.offset }).toEqual({
          page,
          total: api.meta!.total,
          offset: api.meta!.offset,
        });
        expect(result.data, page).toEqual(api.data);
        if (isDefaultQuery(qs)) expect(result.data).toEqual(rows.slice(0, 50));
      }
    });
  }
});
