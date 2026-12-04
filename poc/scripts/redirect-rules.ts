/**
 * Can `/explorer/{c}/npcs/{monsterId}` → `/explorer/{c}/monsters/{id}` be
 * platform 308 redirects instead of static stubs? Same id on both sides, so
 * the id set can be compressed into regex alternations of id ranges.
 * Vercel limits: 2,048 routes per deployment, 4,096 chars per source.
 *   tsx --tsconfig poc/api/tsconfig.json poc/scripts/redirect-rules.ts
 */
import { writeFileSync } from "node:fs";
import app from "../api/src/app";

async function all(path: string): Promise<{ id: number }[]> {
  const out: { id: number }[] = [];
  for (let offset = 0; ; offset += 200) {
    const b = (await (await app.request(`${path}?limit=200&offset=${offset}`)).json()) as { data: { id: number }[]; meta: { total: number } };
    out.push(...b.data);
    if (out.length >= b.meta.total) return out;
  }
}

/** Regex for an integer range [a, b] (same digit count), e.g. 20001-20099 → 200(0[1-9]|[1-9]\d). */
function rangeRegex(a: number, b: number): string {
  if (a === b) return String(a);
  const as = String(a), bs = String(b);
  if (as.length !== bs.length) return `${rangeRegex(a, 10 ** as.length - 1)}|${rangeRegex(10 ** as.length, b)}`;
  let i = 0;
  while (i < as.length && as[i] === bs[i]) i++;
  const prefix = as.slice(0, i);
  if (i === as.length - 1) return `${prefix}[${as[i]}-${bs[i]}]`;
  const restLen = as.length - i - 1;
  const lowFull = as.slice(i + 1) === "0".repeat(restLen);
  const highFull = bs.slice(i + 1) === "9".repeat(restLen);
  if (lowFull && highFull) return `${prefix}[${as[i]}-${bs[i]}]\\d{${restLen}}`;
  // split: [a, x999], middle digits, [y000, b]
  const parts: string[] = [];
  const aTop = Number(as.slice(0, i + 1) + "9".repeat(restLen));
  const bBottom = Number(bs.slice(0, i + 1) + "0".repeat(restLen));
  parts.push(rangeRegex(a, aTop));
  if (Number(bs[i]) - Number(as[i]) > 1) parts.push(`${prefix}[${Number(as[i]) + 1}-${Number(bs[i]) - 1}]\\d{${restLen}}`);
  parts.push(rangeRegex(bBottom, b));
  return parts.join("|");
}

async function main() {
  const C = "/api/interlude";
  const monsters = new Set((await all(`${C}/monsters`)).map((r) => r.id));
  const npcIds = (await all(`${C}/raw/npcs`)).map((r) => r.id).sort((a, b) => a - b);
  // Maximal runs of consecutive raw NPC ids that are all canonical monsters
  // (ids in between that are not NPCs at all can be included safely: they 404 anyway).
  const ranges: [number, number][] = [];
  let start: number | null = null, prev = -1;
  for (const id of npcIds) {
    if (monsters.has(id)) {
      if (start === null) start = id;
      prev = id;
    } else if (start !== null) {
      ranges.push([start, prev]);
      start = null;
    }
  }
  if (start !== null) ranges.push([start, prev]);
  const alternatives = ranges.map(([a, b]) => rangeRegex(a, b));
  const rules: string[] = [];
  let cur: string[] = [];
  const prefix = "/explorer/:c(interlude)/npcs/:id(";
  for (const alt of alternatives) {
    if ((prefix + [...cur, alt].join("|") + ")").length > 4000) {
      rules.push(prefix + cur.join("|") + ")");
      cur = [];
    }
    cur.push(alt);
  }
  if (cur.length) rules.push(prefix + cur.join("|") + ")");
  // sanity: every monster id matches, no non-monster npc id matches
  const res = rules.map((r) => new RegExp(`^(?:${r.slice(prefix.length, -1)})$`));
  const hit = (id: number) => res.some((re) => re.test(String(id)));
  const missed = [...monsters].filter((id) => !hit(id)).length;
  const wrong = npcIds.filter((id) => !monsters.has(id) && hit(id)).length;
  writeFileSync(new URL("../deploy/monster-redirect-rules.json", import.meta.url), JSON.stringify(rules, null, 2) + "\n");
  console.log(JSON.stringify({ monsterIds: monsters.size, idRanges: ranges.length, rules: rules.length, longestRuleChars: Math.max(...rules.map((r) => r.length)), totalChars: rules.reduce((n, r) => n + r.length, 0), monsterIdsNotMatched: missed, nonMonsterNpcIdsMatched: wrong }));
}

main();
