import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import app from "@l2api/api";
import { vercelConfig } from "../apps/explorer/scripts/vercel-config";

// The static explorer's hosting rules depend on the dataset (monster ids),
// so apps/explorer/vercel.json is generated. Regenerate with
// `pnpm --filter @l2api/explorer gen:vercel` when this fails.

async function ids(listPath: string): Promise<number[]> {
  const out: number[] = [];
  for (let offset = 0; ; offset += 200) {
    const body = (await (await app.request(`${listPath}?limit=200&offset=${offset}`)).json()) as {
      data: { id: number }[];
      meta: { total: number };
    };
    out.push(...body.data.map((r) => r.id));
    if (out.length >= body.meta.total) return out;
  }
}

describe("explorer vercel.json", () => {
  it("is up to date", async () => {
    const committed = JSON.parse(readFileSync(path.join(__dirname, "../apps/explorer/vercel.json"), "utf8"));
    expect(committed).toEqual(await vercelConfig());
  });

  it("redirects /npcs/{id} of every canonical monster, and of nothing that has an NPC page", async () => {
    const config = await vercelConfig();
    const rules = config.redirects
      .filter((r) => r.source.startsWith("/interlude/npcs/:id("))
      .map((r) => new RegExp(`^(?:${r.source.slice("/interlude/npcs/:id(".length, -1)})$`));
    const redirected = (id: number) => rules.some((re) => re.test(String(id)));

    const monsters = new Set(await ids("/api/interlude/monsters"));
    const rawNpcs = await ids("/api/interlude/raw/npcs");
    expect([...monsters].filter((id) => !redirected(id))).toEqual([]);
    // Non-monster NPC pages and alias redirect stubs must stay reachable.
    expect(rawNpcs.filter((id) => !monsters.has(id) && redirected(id))).toEqual([]);
    for (const r of config.redirects) expect(r.source.length).toBeLessThanOrEqual(4096);
  });
});
