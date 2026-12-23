/**
 * Recordings of the public API for `pnpm data:diff`.
 *
 * A recording holds what a checkout answers, taken in-process without a
 * server: every route for every entity, and a fixed list of typical queries.
 * It does not try every combination of parameters.
 *
 * Every answer is kept as it was given, with status, headers and body. A list
 * that is longer than its answer is also asked for all its pages, and these
 * answers are kept in the same way.
 *
 * File format: gzip; first line the commit, then one line per request:
 * route, request and `RecordedResponse` (JSON), separated by tabs.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { pathToFileURL } from "node:url";
import zlib from "node:zlib";
import { CONTRACT_CASES } from "./contract-cases";

export interface Recording {
  /** Commit of the recorded checkout, with "-dirty" for uncommitted changes. */
  commit: string;
  /** `route<TAB>request` → the response as JSON, see `RecordedResponse`. */
  responses: Map<string, Buffer>;
}

interface Answer {
  status: number;
  headers: Record<string, string>;
  body: unknown;
}

/** The answer for one page of a list. `query` is what was added to the request. */
export interface RecordedPage extends Answer {
  query: string;
}

export interface RecordedResponse extends Answer {
  /** Only for a list that is longer than this answer: all its pages, from the first row on. */
  pages?: RecordedPage[];
}

/** The part of a Hono app that is needed here. */
interface App {
  request(url: string, init?: RequestInit): Response | Promise<Response>;
}

/** What gets recorded. */
export interface Checkout {
  /** See `Recording`. */
  commit: string;
  app: App;
  routes: string[];
  chronicles: string[];
  idsOf: (chronicle: string, collection: string) => number[];
}

// --- What is asked ---

/**
 * Dataset file and field with the ids of a collection. The files know more
 * ids than the lists show: merged NPCs, special ability versions.
 */
const ID_SOURCES: Record<string, [file: string, field: string]> = {
  items: ["items.json", "id"],
  npcs: ["npcs.json", "id"],
  monsters: ["npcs.json", "id"],
  "drops/npc": ["npcs.json", "id"],
  "raw/npcs": ["npcs.json", "id"],
  "raw/monsters": ["npcs.json", "id"],
  quests: ["quests.json", "id"],
  classes: ["classes.json", "id"],
  hennas: ["hennas.json", "symbolId"],
};

/** Route under which the typical queries are recorded. */
export const QUERY_ROUTE = "typical queries";

/** Sorting, filters, search and paging that the contract cases do not have. */
const LIST_QUERIES = [
  ...["id", "-id", "name", "-name", "grade", "-grade"].map((sort) => `/items?sort=${sort}`),
  ...["id", "-id", "name", "-name", "level", "-level"].flatMap((sort) => [`/npcs?sort=${sort}`, `/monsters?sort=${sort}`]),
  "/items?q=",
  "/items?q=of%20nobility",
  "/items?type=armor&grade=s&limit=200",
  "/items?limit=0",
  "/items?offset=999999",
  "/items/57/dropped-by",
  "/npcs?npcType=Merchant&limit=200",
  "/npcs?levelMin=80",
  "/npcs?levelMin=30&levelMax=20",
  "/monsters?npcType=RaidBoss&sort=-level",
  "/monsters?npcType=Folk",
  "/monsters?q=queen%20ant",
  "/raw/npcs?q=wolf&sort=-level",
  "/raw/monsters?levelMin=20&levelMax=21",
  "/quests?q=love",
];

const QUERIES = [
  ...CONTRACT_CASES.filter((c) => c.path.startsWith("/api")),
  ...LIST_QUERIES.map((query) => ({ path: `/api/interlude${query}`, method: undefined, headers: undefined })),
];

/** One request per route, or per route and entity if the route takes an id. */
export function* planRequests({ routes, chronicles, idsOf }: Omit<Checkout, "app" | "commit">): Generator<{ route: string; url: string }> {
  for (const route of routes) {
    for (const chronicle of route.includes(":chronicle") ? chronicles : [""]) {
      const [start, end] = route.replace(":chronicle", chronicle).split(":id");
      if (end === undefined) {
        yield { route, url: start };
        continue;
      }
      const collection = start.slice(`/api/${chronicle}/`.length, -1);
      for (const id of idsOf(chronicle, collection)) yield { route, url: start + id + end };
    }
  }
}

export function readIds(root: string, chronicle: string, collection: string): number[] {
  const source = ID_SOURCES[collection];
  if (!source) throw new Error(`No ids known for "${collection}": add it to ID_SOURCES in response-recording.ts`);
  const [file, field] = source;
  const rows: Array<Record<string, number>> = JSON.parse(
    fs.readFileSync(path.join(root, "data/generated", chronicle, file), "utf-8")
  );
  return [...new Set(rows.map((row) => row[field]))];
}

// --- Recording ---

/** The largest page that the API gives. */
const PAGE_SIZE = 200;

async function ask(app: App, url: string, init?: RequestInit): Promise<Answer> {
  const response = await app.request(url, init);
  const text = await response.text();
  const isJson = response.headers.get("content-type")?.includes("json") && text !== "";
  return { status: response.status, headers: Object.fromEntries(response.headers), body: isJson ? JSON.parse(text) : text };
}

/** The rows of a list, or `undefined` for any other body. */
export function rowsOf(body: unknown): unknown[] | undefined {
  const data = (body as { data?: unknown } | null)?.data;
  return Array.isArray(data) ? data : undefined;
}

async function askWithPages(app: App, url: string): Promise<RecordedResponse> {
  const answer = await ask(app, url);
  const rows = rowsOf(answer.body);
  const total = (answer.body as { meta?: { total?: number } } | null)?.meta?.total ?? 0;
  if (!rows || rows.length >= total) return answer;
  const pages: RecordedPage[] = [];
  for (let offset = 0; offset < total; offset += PAGE_SIZE) {
    const query = `limit=${PAGE_SIZE}&offset=${offset}`;
    const page = await ask(app, `${url}?${query}`);
    pages.push({ query, ...page });
    if (rowsOf(page.body)?.length === 0) break; // the list ends before its `total`
  }
  return { ...answer, pages };
}

export async function openCheckout(root: string): Promise<Checkout> {
  // The app of that checkout, with the dataset of that checkout.
  process.env.L2API_ROOT = root;
  const load = (file: string) => import(pathToFileURL(path.join(root, file)).href);
  return {
    commit: execFileSync("git", ["-C", root, "describe", "--always", "--dirty"], { encoding: "utf-8" }).trim(),
    app: (await load("apps/api/src/app.ts")).default,
    routes: (await load("apps/api/src/route-table.ts")).ROUTES.map(([route]: [string]) => route),
    chronicles: fs.readdirSync(path.join(root, "data/generated")).filter((name) => !name.startsWith(".")),
    idsOf: (chronicle, collection) => readIds(root, chronicle, collection),
  };
}

async function* recordingLines(checkout: Checkout): AsyncGenerator<string> {
  yield `${checkout.commit}\n`;
  for (const { route, url } of planRequests(checkout)) {
    yield `${route}\t${url}\t${JSON.stringify(await askWithPages(checkout.app, url))}\n`;
  }
  for (const { path: url, method = "GET", headers } of QUERIES) {
    yield `${QUERY_ROUTE}\t${method} ${url}\t${JSON.stringify(await ask(checkout.app, url, { method, headers }))}\n`;
  }
}

export async function writeRecording(checkout: Checkout, file: string): Promise<void> {
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  await pipeline(recordingLines(checkout), zlib.createGzip(), fs.createWriteStream(file));
}

export function readRecording(file: string): Recording {
  const content = zlib.gunzipSync(fs.readFileSync(file));
  const responses = new Map<string, Buffer>();
  let start = content.indexOf("\n") + 1;
  const commit = content.toString("utf-8", 0, start - 1);
  while (start < content.length) {
    const end = content.indexOf("\n", start);
    const json = content.indexOf("\t", content.indexOf("\t", start) + 1) + 1;
    responses.set(content.toString("utf-8", start, json - 1), content.subarray(json, end));
    start = end + 1;
  }
  return { commit, responses };
}
