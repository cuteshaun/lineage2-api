/**
 * Compares two recordings of the public API and says what changed for its
 * users: which responses, in which field, from which value to which.
 *
 * Rows of a list are matched by what they are about (item, NPC, skill, …),
 * not by position, so one new row is one difference. A changed order is
 * reported on its own; rows are counted from 0. A field that is `null` and one
 * that is absent differ.
 *
 * The pages of a long list are compared one by one (`pages`), except for their
 * rows: a new row moves the others from page to page, so the rows of all pages
 * are compared as one list (`all rows`).
 */
import { rowsOf, type RecordedResponse, type Recording } from "./response-recording";

/** Fields that say what a row is about; `query` is for the pages of a list. */
const IDENTITY = [
  "id", "symbolId", "itemId", "npcId", "skillId", "skillLevel", "recipeItemId", "multisellId", "buyListId", "stepIndex",
  "stat", "x", "y", "z", "query",
];
/** Objects in a row whose id says what the row is about. */
const NESTED_IDENTITY = ["npc", "quest", "produces"];

const EXAMPLES = 3;
const MAX_VALUE_LENGTH = 120;

/** `undefined` stands for "absent"; JSON has no such value. */
type Report = (path: string, place: string, before: unknown, after: unknown) => void;
type Row = Record<string, unknown>;

const isObject = (value: unknown): value is Row => typeof value === "object" && value !== null && !Array.isArray(value);

function identityOf(value: unknown): string {
  if (!isObject(value)) return JSON.stringify(value);
  const parts: string[] = [];
  for (const field of IDENTITY) if (value[field] != null) parts.push(`${field} ${value[field]}`);
  for (const field of NESTED_IDENTITY) {
    const nested = value[field];
    if (isObject(nested)) parts.push(`${field} ${identityOf(nested)}`);
  }
  if (parts.length === 0 && value.name != null) parts.push(`name ${value.name}`);
  return parts.length > 0 ? parts.join(", ") : JSON.stringify(value);
}

/**
 * Reports every difference between two JSON values. `path` names the field
 * for all rows (`data.skills[].name`), `place` the exact spot
 * (`data.skills[id 3].name`).
 */
export function diffValues(before: unknown, after: unknown, report: Report, path = "", place = ""): void {
  if (Array.isArray(before) && Array.isArray(after)) {
    diffRows(before, after, report, path, place);
  } else if (isObject(before) && isObject(after)) {
    const dot = path === "" ? "" : ".";
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
      diffValues(before[key], after[key], report, `${path}${dot}${key}`, `${place}${dot}${key}`);
    }
  } else if (JSON.stringify(before) !== JSON.stringify(after)) {
    report(path, place, before, after);
  }
}

function diffRows(before: unknown[], after: unknown[], report: Report, path: string, place: string): void {
  // Position in `after` for every row of `before`; equal rows first, then rows about the same thing.
  const matches = new Array<number | undefined>(before.length).fill(undefined);
  const taken = new Set<number>();
  for (const keyOf of [(row: unknown) => JSON.stringify(row), identityOf]) {
    const free = new Map<string, number[]>();
    after.forEach((row, i) => {
      if (taken.has(i)) return;
      const key = keyOf(row);
      const positions = free.get(key);
      if (positions) positions.push(i);
      else free.set(key, [i]);
    });
    before.forEach((row, i) => {
      if (matches[i] !== undefined) return;
      matches[i] = free.get(keyOf(row))?.shift();
      if (matches[i] !== undefined) taken.add(matches[i]!);
    });
  }

  before.forEach((row, i) => {
    const at = `${place}[${identityOf(row)}]`;
    if (matches[i] === undefined) report(`${path}[]`, at, row, undefined);
    else diffValues(row, after[matches[i]!], report, `${path}[]`, at);
  });
  after.forEach((row, i) => {
    if (!taken.has(i)) report(`${path}[]`, `${place}[${identityOf(row)}]`, undefined, row);
  });

  // The rows that are in both lists, in the order of each. Several of them can
  // be about the same thing, so they are named with their old position.
  const oldOrder = matches.flatMap((to, from) => (to === undefined ? [] : [{ from, to }]));
  const newOrder = [...oldOrder].sort((a, b) => a.to - b.to);
  const start = oldOrder.findIndex((row, i) => row !== newOrder[i]);
  if (start !== -1) {
    const names = (rows: typeof oldOrder) => rows.slice(start).map(({ from }) => `${identityOf(before[from])} (row ${from})`);
    report(`${path} (order)`, `${place} from row ${oldOrder[start].from}`, names(oldOrder), names(newOrder));
  }
}

// --- The report ---

interface Group {
  count: number;
  examples: string[];
}

interface RouteChanges {
  changed: number;
  onlyBefore: string[];
  onlyAfter: string[];
  /** Field path and kind of change → how often, with examples. */
  fields: Map<string, Group>;
}

const show = (value: unknown): string => {
  const text = value === undefined ? "absent" : JSON.stringify(value);
  return text.length > MAX_VALUE_LENGTH ? `${text.slice(0, MAX_VALUE_LENGTH)}…` : text;
};

/** The rows of all pages; an answer without `pages` is the only one. */
const allRowsOf = (response: RecordedResponse) => (response.pages ?? [response]).flatMap(({ body }) => rowsOf(body) ?? []);

/** The pages with the number of their rows instead of the rows. */
const pagesOf = ({ pages = [] }: RecordedResponse) =>
  pages.map((page) => {
    const rows = rowsOf(page.body);
    return rows ? { ...page, body: { ...(page.body as Row), data: `${rows.length} rows` } } : page;
  });

function diffResponses(before: RecordedResponse, after: RecordedResponse, report: Report): void {
  // Another status means another kind of body: comparing the two says nothing.
  if (before.status !== after.status) return report("status", "status", before.status, after.status);
  diffValues(before.headers, after.headers, report, "header", "header");
  diffValues(before.body, after.body, report);
  if (!before.pages && !after.pages) return;
  diffValues(pagesOf(before), pagesOf(after), report, "pages", "pages");
  diffValues(allRowsOf(before), allRowsOf(after), report, "all rows", "all rows");
}

/** What changed, by route. Routes without changes are left out. */
export function compareRecordings(before: Recording, after: Recording): Map<string, RouteChanges> {
  const routes = new Map<string, RouteChanges>();
  const changesOf = (route: string) => {
    let changes = routes.get(route);
    if (!changes) routes.set(route, (changes = { changed: 0, onlyBefore: [], onlyAfter: [], fields: new Map() }));
    return changes;
  };

  for (const [key, line] of before.responses) {
    const [route, request] = key.split("\t");
    const other = after.responses.get(key);
    if (!other) {
      changesOf(route).onlyBefore.push(request);
      continue;
    }
    if (line.equals(other)) continue;
    const changes = changesOf(route);
    changes.changed++;
    let found = false;
    const add = (field: string, example: string) => {
      found = true;
      const group = changes.fields.get(field) ?? { count: 0, examples: [] };
      changes.fields.set(field, group);
      group.count++;
      if (group.examples.length < EXAMPLES) group.examples.push(`${request} ${example}`);
    };
    diffResponses(JSON.parse(line.toString()), JSON.parse(other.toString()), (path, place, a, b) => {
      const kind = a === undefined ? "added" : b === undefined ? "removed" : "changed";
      add(`${path}: ${kind}`, `${place}: ${show(a)} -> ${show(b)}`);
    });
    if (!found) add("order of the fields in an object", "");
  }
  for (const key of after.responses.keys()) {
    const [route, request] = key.split("\t");
    if (!before.responses.has(key)) changesOf(route).onlyAfter.push(request);
  }
  return routes;
}

export function formatReport(before: Recording, after: Recording, routes: Map<string, RouteChanges>): string {
  const lines = [
    `before: ${before.commit}, ${before.responses.size} requests`,
    `after:  ${after.commit}, ${after.responses.size} requests`,
  ];
  if (routes.size === 0) lines.push("", "No differences.");
  for (const [route, { changed, onlyBefore, onlyAfter, fields }] of routes) {
    lines.push("", `${route}: ${changed} changed, ${onlyBefore.length} only before, ${onlyAfter.length} only after`);
    for (const [label, requests] of [["only before", onlyBefore], ["only after", onlyAfter]] as const) {
      if (requests.length > 0) lines.push(`  ${label}: ${requests.slice(0, EXAMPLES).join(", ")}${requests.length > EXAMPLES ? ", …" : ""}`);
    }
    for (const [field, { count, examples }] of fields) {
      lines.push(`  ${field} (${count})`, ...examples.map((example) => `    ${example}`));
    }
  }
  return lines.join("\n");
}
