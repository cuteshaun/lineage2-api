/**
 * Which ids does each detail endpoint answer with 200, compared with the ids
 * its list endpoint exposes? And for NPC ids outside the cleaned list, which
 * canonical NPC does the API return?
 *   tsx --tsconfig poc/api/tsconfig.json poc/scripts/detail-id-coverage.ts
 */
import app from "../api/src/app";
import { getChronicleIndexes } from "../../src/lib/data/indexes";

const C = "/api/interlude";

async function json<T>(path: string): Promise<{ status: number; body: T }> {
  const res = await app.request(path);
  return { status: res.status, body: (await res.json()) as T };
}

async function main() {
  const I = getChronicleIndexes("interlude");

  // Items: every id in the dataset vs. the public list.
  const publicIds = new Set(I.publicItems.map((i) => i.id));
  const allItems = [...I.itemsById.keys()];
  let itemDetail200 = 0, nonPublic200 = 0;
  const nonPublicNames: string[] = [];
  for (const id of allItems) {
    const { status, body } = await json<{ data: { name: string } }>(`${C}/items/${id}`);
    if (status === 200) itemDetail200++;
    if (status === 200 && !publicIds.has(id)) {
      nonPublic200++;
      if (nonPublicNames.length < 5) nonPublicNames.push(`${id} ${body.data.name}`);
    }
  }
  const saVariants = [...I.saBaseByVariantId.keys()].filter((id) => !publicIds.has(id)).length;
  console.log(`items: dataset=${allItems.length} public(list)=${publicIds.size} detail200=${itemDetail200} nonPublicDetail200=${nonPublic200} (SA variants among them: ${saVariants})`, nonPublicNames);

  // NPCs: raw ids outside the cleaned list.
  const cleaned = new Set(I.cleanedNpcs.map((n) => n.id));
  const monsters = new Set(I.cleanedMonsters.map((n) => n.id));
  let alias200 = 0, aliasToSelf = 0, aliasToOther = 0, aliasToMonster = 0, alias404 = 0;
  for (const n of I.rawNpcs) {
    if (cleaned.has(n.id)) continue;
    const { status, body } = await json<{ data: { id: number } }>(`${C}/npcs/${n.id}`);
    if (status !== 200) { alias404++; continue; }
    alias200++;
    if (body.data.id === n.id) aliasToSelf++;
    else aliasToOther++;
    if (monsters.has(body.data.id)) aliasToMonster++;
  }
  console.log(`npcs: raw=${I.rawNpcs.length} cleaned=${cleaned.size} monsters=${monsters.size} rawNotCleaned200=${alias200} (returns canonical id: ${aliasToOther}, returns own id: ${aliasToSelf}, canonical is a monster: ${aliasToMonster}) rawNotCleaned404=${alias404}`);

  // Monster detail for raw (non-canonical) monster ids?
  let monsterAlias200 = 0;
  for (const n of I.rawMonsters) {
    if (monsters.has(n.id)) continue;
    if ((await app.request(`${C}/monsters/${n.id}`)).status === 200) monsterAlias200++;
  }
  console.log(`monsters: rawMonsters=${I.rawMonsters.length} canonical=${monsters.size} nonCanonical /monsters/{id} 200: ${monsterAlias200}`);
}

main();
