/**
 * Hosting rules for the static explorer on Vercel (apps/explorer/vercel.json).
 *
 *   pnpm --filter @l2api/explorer gen:vercel
 *
 * The monster redirects depend on the dataset, so the file is generated;
 * tests/explorer-vercel-config.test.ts fails when the committed copy is stale.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import api from "@l2api/api";

const CHRONICLE = "interlude";
// tsx loads the API package as CommonJS, where this default import is the
// module object; under Vite (tests) it is the app itself.
const app = (api as unknown as { default?: typeof api }).default ?? api;

// Game icons have stable, unhashed URLs: one day in the browser plus a week
// of stale-while-revalidate, as before (never `immutable`).
const ICON_CACHE_CONTROL = "public, max-age=86400, stale-while-revalidate=604800";
// Content-hashed build output: bundles, search indexes, "Show more" lists.
const IMMUTABLE = "public, max-age=31536000, immutable";

// Vercel caps a route source at 4,096 characters.
const MAX_SOURCE_LENGTH = 4000;

async function listIds(path: string): Promise<number[]> {
  const ids: number[] = [];
  for (let offset = 0; ; offset += 200) {
    const res = await app.request(`${path}?limit=200&offset=${offset}`);
    if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
    const body = (await res.json()) as { data: { id: number }[]; meta: { total: number } };
    ids.push(...body.data.map((r) => r.id));
    if (ids.length >= body.meta.total || body.data.length === 0) return ids;
  }
}

/** Regex alternation for the integers a..b, e.g. 20001..20099 → 2000[1-9]|200[1-9]\d{1}. */
export function rangeRegex(a: number, b: number): string {
  if (a === b) return String(a);
  const as = String(a);
  const bs = String(b);
  if (as.length !== bs.length) return `${rangeRegex(a, 10 ** as.length - 1)}|${rangeRegex(10 ** as.length, b)}`;
  let i = 0;
  while (i < as.length && as[i] === bs[i]) i++;
  const prefix = as.slice(0, i);
  if (i === as.length - 1) return `${prefix}[${as[i]}-${bs[i]}]`;
  const rest = as.length - i - 1;
  if (as.slice(i + 1) === "0".repeat(rest) && bs.slice(i + 1) === "9".repeat(rest)) {
    return `${prefix}[${as[i]}-${bs[i]}]\\d{${rest}}`;
  }
  const parts = [rangeRegex(a, Number(as.slice(0, i + 1) + "9".repeat(rest)))];
  if (Number(bs[i]) - Number(as[i]) > 1) parts.push(`${prefix}[${Number(as[i]) + 1}-${Number(bs[i]) - 1}]\\d{${rest}}`);
  parts.push(rangeRegex(Number(bs.slice(0, i + 1) + "0".repeat(rest)), b));
  return parts.join("|");
}

/**
 * `/npcs/{id}` of a canonical monster → `/monsters/{id}` (old drop tables
 * linked monsters under /npcs). Ids are compressed into ranges over the raw
 * NPC id sequence: a range never spans an id that has a page of its own.
 */
export async function monsterRedirects() {
  const monsters = new Set(await listIds(`/api/${CHRONICLE}/monsters`));
  const npcIds = (await listIds(`/api/${CHRONICLE}/raw/npcs`)).sort((x, y) => x - y);
  const ranges: [number, number][] = [];
  let start: number | null = null;
  let prev = 0;
  for (const id of npcIds) {
    if (monsters.has(id)) {
      start ??= id;
      prev = id;
    } else if (start !== null) {
      ranges.push([start, prev]);
      start = null;
    }
  }
  if (start !== null) ranges.push([start, prev]);

  const prefix = `/${CHRONICLE}/npcs/:id(`;
  const groups: string[][] = [[]];
  for (const alt of ranges.map(([x, y]) => rangeRegex(x, y))) {
    const current = groups[groups.length - 1];
    if (current.length > 0 && `${prefix}${[...current, alt].join("|")})`.length > MAX_SOURCE_LENGTH) groups.push([alt]);
    else current.push(alt);
  }
  return groups.map((alts) => ({
    source: `${prefix}${alts.join("|")})`,
    destination: `/${CHRONICLE}/monsters/:id`,
    permanent: true,
  }));
}

export async function vercelConfig() {
  return {
    $schema: "https://openapi.vercel.sh/vercel.json",
    framework: null,
    installCommand: "pnpm install --frozen-lockfile",
    buildCommand: "pnpm build",
    outputDirectory: "dist",
    cleanUrls: true,
    trailingSlash: false,
    redirects: [
      { source: "/", destination: `/${CHRONICLE}`, permanent: false },
      // The old explorer served its own copy of the API; the API lives at l2api.dev.
      { source: "/api/:path*", destination: "https://l2api.dev/api/:path*", permanent: true },
      ...(await monsterRedirects()),
    ],
    headers: [
      { source: "/icons/(.*)", headers: [{ key: "Cache-Control", value: ICON_CACHE_CONTROL }] },
      { source: "/_astro/(.*)", headers: [{ key: "Cache-Control", value: IMMUTABLE }] },
      { source: "/search/(.*)", headers: [{ key: "Cache-Control", value: IMMUTABLE }] },
      { source: "/data/(.*)", headers: [{ key: "Cache-Control", value: IMMUTABLE }] },
    ],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.env.L2API_ROOT ??= fileURLToPath(new URL("../../..", import.meta.url));
  const out = fileURLToPath(new URL("../vercel.json", import.meta.url));
  writeFileSync(out, `${JSON.stringify(await vercelConfig(), null, 2)}\n`);
  console.log(`wrote ${out}`);
}
