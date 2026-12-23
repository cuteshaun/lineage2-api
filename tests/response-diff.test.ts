import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { afterAll, describe, expect, it } from "vitest";
import { compareRecordings, diffValues, formatReport } from "../scripts/audit/response-diff";
import {
  openCheckout,
  planRequests,
  readIds,
  readRecording,
  writeRecording,
  type RecordedPage,
  type RecordedResponse,
  type Recording,
} from "../scripts/audit/response-recording";
import { ROUTES } from "../apps/api/src/route-table";

const ROUTE = "/api/:chronicle/things/:id";

/** A recording of one route: request → body, or a whole response. */
function recording(bodies: Record<string, unknown>, response: Partial<RecordedResponse> = {}): Recording {
  const responses = Object.entries(bodies).map(([request, body]): [string, Buffer] => [
    `${ROUTE}\t${request}`,
    Buffer.from(JSON.stringify({ status: 200, headers: {}, body, ...response })),
  ]);
  return { commit: "test", responses: new Map(responses) };
}

/** The fields that changed, as `path: kind (count)`. */
function fieldsOf(before: Recording, after: Recording): string[] {
  const changes = compareRecordings(before, after).get(ROUTE);
  return changes ? [...changes.fields].map(([field, { count }]) => `${field} (${count})`) : [];
}
const fields = (before: unknown, after: unknown) => fieldsOf(recording({ a: before }), recording({ a: after }));

describe("comparison of recordings", () => {
  it("finds nothing in equal recordings", () => {
    const [before, after] = [recording({ a: { data: [{ id: 1 }] } }), recording({ a: { data: [{ id: 1 }] } })];
    const changes = compareRecordings(before, after);
    expect(changes.size).toBe(0);
    expect(formatReport(before, after, changes)).toContain("No differences.");
  });

  it("matches rows by what they are about, not by position", () => {
    const rows = [{ id: 1, name: "a" }, { id: 2, name: "b" }, { id: 3, name: "c" }];
    expect(fields(rows, rows.slice(1))).toEqual(["[]: removed (1)"]);
    expect(fields(rows, [{ id: 9, name: "new" }, ...rows])).toEqual(["[]: added (1)"]);
    expect(fields(rows, [rows[0], { id: 2, name: "B" }, rows[2]])).toEqual(["[].name: changed (1)"]);
  });

  it("reports a changed order once", () => {
    const rows = [{ id: 1 }, { id: 2 }, { id: 3 }];
    expect(fields(rows, [rows[1], rows[0], rows[2]])).toEqual([" (order): changed (1)"]);
  });

  it("says from which row on the order changed, also for rows about the same thing", () => {
    const orders = (before: unknown[], after: unknown[]) => {
      const reports: unknown[] = [];
      diffValues(before, after, (path, ...rest) => path.endsWith("(order)") && reports.push(rest), "drops", "drops");
      return reports;
    };
    const [adena, drop, spoil, bone] = [{ itemId: 57 }, { itemId: 17, chance: 70 }, { itemId: 17, chance: 5 }, { itemId: 20 }];
    expect(orders([adena, drop, spoil, bone], [adena, spoil, drop, bone])).toEqual([
      ["drops from row 1", ["itemId 17 (row 1)", "itemId 17 (row 2)", "itemId 20 (row 3)"], ["itemId 17 (row 2)", "itemId 17 (row 1)", "itemId 20 (row 3)"]],
    ]);
    // Rows that were removed or added are no change of the order, and do not hide one.
    expect(orders([adena, drop, spoil, bone], [{ itemId: 1 }, drop, spoil, bone])).toEqual([]);
    expect(orders([adena, drop, spoil, bone], [{ itemId: 1 }, drop, bone, spoil])).toEqual([
      ["drops from row 2", ["itemId 17 (row 2)", "itemId 20 (row 3)"], ["itemId 20 (row 3)", "itemId 17 (row 2)"]],
    ]);
    // Rows that are exactly the same cannot change places.
    expect(orders([drop, drop, bone], [drop, drop, bone])).toEqual([]);
  });

  it("keeps rows about the same thing apart", () => {
    const drop = { itemId: 57, type: "regular", chance: 70 };
    const spoil = { itemId: 57, type: "spoil", chance: 5 };
    const changed = { ...spoil, chance: 6 };
    expect(fields({ drops: [drop, spoil] }, { drops: [drop, changed] })).toEqual(["drops[].chance: changed (1)"]);
    expect(fields({ drops: [drop, drop] }, { drops: [drop] })).toEqual(["drops[]: removed (1)"]);
  });

  it("matches rows by a nested id", () => {
    const row = (id: number, price: number) => ({ npc: { id, name: "Merchant" }, price });
    expect(fields([row(1, 10), row(2, 20)], [row(1, 10), row(2, 25)])).toEqual(["[].price: changed (1)"]);
  });

  it("tells null, absent and a value apart", () => {
    expect(fields({ price: null }, {})).toEqual(["price: removed (1)"]);
    expect(fields({}, { price: null })).toEqual(["price: added (1)"]);
    expect(fields({ price: null }, { price: 0 })).toEqual(["price: changed (1)"]);
  });

  it("reports an answer that only orders its fields differently", () => {
    expect(fields({ a: 1, b: 2 }, { b: 2, a: 1 })).toEqual(["order of the fields in an object (1)"]);
  });

  it("reports the status instead of comparing an answer with an error", () => {
    expect(fieldsOf(recording({ a: { data: 1 } }), recording({ a: { error: "gone" } }, { status: 404 }))).toEqual(["status: changed (1)"]);
    const noStore = { headers: { "cache-control": "no-store" } };
    expect(fieldsOf(recording({ a: 1 }), recording({ a: 1 }, noStore))).toEqual(["header.cache-control: added (1)"]);
  });

  it("lists entities that vanished or appeared, with examples of what changed", () => {
    const before = recording({ "/1": { name: "Adena" }, "/2": {} });
    const after = recording({ "/1": { name: "Gold" }, "/3": {} });
    const report = formatReport(before, after, compareRecordings(before, after));
    expect(report).toContain(`${ROUTE}: 1 changed, 1 only before, 1 only after`);
    expect(report).toContain("only before: /2");
    expect(report).toContain("only after: /3");
    expect(report).toContain('/1 name: "Adena" -> "Gold"');
  });
});

describe("comparison of long lists", () => {
  /** A list with 2 rows per page and in its default answer. */
  function list(ids: number[]): Recording {
    const body = (offset: number) => ({ data: ids.slice(offset, offset + 2).map((id) => ({ id })), meta: { total: ids.length, offset } });
    const pages: RecordedPage[] = [];
    for (let offset = 0; offset < ids.length; offset += 2) {
      pages.push({ query: `offset=${offset}`, status: 200, headers: {}, body: body(offset) });
    }
    return recording({ a: body(0) }, pages.length > 1 ? { pages } : {});
  }

  it("finds one new row, although it moves the others from page to page", () => {
    const changes = fieldsOf(list([1, 2, 3, 4, 5]), list([9, 1, 2, 3, 4, 5]));
    expect(changes).toContain("all rows[]: added (1)");
    expect(changes).toContain('pages[].body.data: changed (1)'); // the last page: 1 row, now 2
    expect(changes).not.toContain("all rows[]: removed (1)");
  });

  it("compares all rows of a list that got its first or lost its last further page", () => {
    expect(fieldsOf(list([1, 2]), list([1, 2, 3, 4]))).toEqual(["meta.total: changed (1)", "pages[]: added (2)", "all rows[]: added (2)"]);
    expect(fieldsOf(list([1, 2, 3, 4]), list([1, 2]))).toEqual(["meta.total: changed (1)", "pages[]: removed (2)", "all rows[]: removed (2)"]);
  });
});

/** The recorder and the comparison together, on two long lists of the real API. */
describe("a recording of the API", () => {
  const DROPPED_BY = "/api/:chronicle/items/:id/dropped-by";
  const ADENA = "/api/interlude/items/57/dropped-by";
  const VARNISH = "/api/interlude/items/1865/dropped-by";
  const checkout = openCheckout(path.join(__dirname, ".."));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "l2api-"));
  afterAll(() => fs.rmSync(dir, { recursive: true }));

  interface ListBody {
    data: Array<Record<string, unknown>>;
    meta: Record<string, unknown>;
  }
  type Change = (body: ListBody, headers: Headers) => object | void;

  /** Records the two lists. The answer to `request` is changed first. */
  async function record(request?: string, change: Change = () => {}): Promise<Recording> {
    const { app, ...rest } = await checkout;
    const changed = async (url: string, init?: RequestInit) => {
      const response = await app.request(url, init);
      if (url !== request) return response;
      const body = (await response.json()) as ListBody;
      const headers = new Headers(response.headers);
      const error = change(body, headers);
      return Response.json(error ?? body, { headers, status: error ? 500 : response.status });
    };
    const file = path.join(dir, "recording.gz");
    await writeRecording({ ...rest, app: { request: changed }, routes: [DROPPED_BY], idsOf: () => [57, 1865] }, file);
    return readRecording(file);
  }

  const entry = ({ responses }: Recording, url: string): RecordedResponse => JSON.parse(String(responses.get(`${DROPPED_BY}\t${url}`)));
  const changedFields = (before: Recording, after: Recording) => {
    const changes = compareRecordings(before, after);
    expect([...changes.keys()]).toEqual([DROPPED_BY]);
    return changes.get(DROPPED_BY)!.fields;
  };

  it("keeps the default answer and every page as the API gave them", async () => {
    const answerTo = async (url: string) => {
      const response = await (await checkout).app.request(url);
      return { status: response.status, headers: Object.fromEntries(response.headers), body: (await response.json()) as ListBody };
    };
    const recording = await record();
    for (const url of [ADENA, VARNISH]) {
      const answer = await answerTo(url);
      const total = Number(answer.body.meta.total);
      const queries = Array.from({ length: Math.ceil(total / 200) }, (_, i) => `limit=200&offset=${i * 200}`);
      expect(queries.length).toBeGreaterThan(1);
      const pages = await Promise.all(queries.map(async (query) => ({ query, ...(await answerTo(`${url}?${query}`)) })));
      expect(entry(recording, url)).toEqual({ ...answer, pages });
      expect(pages.flatMap(({ body }) => body.data)).toHaveLength(total);
    }
  });

  it("shows no differences when nothing changed", async () => {
    expect(compareRecordings(await record(), await record()).size).toBe(0);
  });

  const LATER_PAGE = `${ADENA}?limit=200&offset=200`;
  it.each<{ what: string; request: string; change: Change; fields: string[] }>([
    {
      what: "a field that is missing in the default answer only",
      request: VARNISH,
      change: ({ data }) => data.forEach((row) => delete row.chance),
      fields: ["data[].chance: removed (25)"],
    },
    {
      what: "paging fields and headers that are missing on a later page",
      request: LATER_PAGE,
      change: ({ meta }, headers) => {
        delete meta.offset;
        headers.delete("cache-control");
      },
      fields: ["pages[].headers.cache-control: removed (1)", "pages[].body.meta.offset: removed (1)"],
    },
    {
      what: "a changed row on a later page",
      request: LATER_PAGE,
      change: ({ data }) => void (data[7].chance = -1),
      fields: ["all rows[].chance: changed (1)"],
    },
    {
      what: "a later page with too few rows",
      request: LATER_PAGE,
      change: ({ data }) => void data.pop(),
      fields: ["pages[].body.data: changed (1)", "all rows[]: removed (1)"],
    },
    {
      what: "a later page that fails",
      request: LATER_PAGE,
      change: () => ({ error: "Internal error" }),
      fields: [
        "pages[].status: changed (1)",
        "pages[].body.data: removed (1)",
        "pages[].body.meta: removed (1)",
        "pages[].body.error: added (1)",
        "all rows[]: removed (200)",
      ],
    },
  ])("shows $what", async ({ request, change, fields }) => {
    const changed = changedFields(await record(), await record(request, change));
    expect([...changed].map(([field, { count }]) => `${field} (${count})`)).toEqual(fields);
  });

  it("stops at a page without rows, and shows that the rest is missing", async () => {
    const [before, after] = [await record(), await record(LATER_PAGE, (body) => void (body.data = []))];
    expect(entry(before, ADENA).pages!.length).toBeGreaterThan(2);
    expect(entry(after, ADENA).pages).toHaveLength(2);
    expect([...changedFields(before, after).keys()]).toEqual(["pages[].body.data: changed", "pages[]: removed", "all rows[]: removed"]);
  });
});

describe("recordings", () => {
  it("covers every route, for every entity including hidden and merged ones", () => {
    const repo = path.join(__dirname, "..");
    const routes = ROUTES.map(([route]) => route);
    const idsOf = (chronicle: string, collection: string) => readIds(repo, chronicle, collection);
    const requests = [...planRequests({ routes, chronicles: ["interlude"], idsOf })];
    expect(new Set(requests.map((r) => r.route))).toEqual(new Set(routes));
    const urls = new Set(requests.map((r) => r.url));
    // "Stormbringer - Critical Anger" is in no list, and many NPC ids are merged into another one.
    const npcs: Array<{ id: number }> = JSON.parse(fs.readFileSync(path.join(repo, "data/generated/interlude/npcs.json"), "utf-8"));
    for (const url of ["/api/interlude/items/4681", ...npcs.map(({ id }) => `/api/interlude/npcs/${id}/drops`)]) {
      expect(urls.has(url), url).toBe(true);
    }
  });

  it("needs to know the ids of a new collection", () => {
    const idsOf = (chronicle: string, collection: string) => readIds("", chronicle, collection);
    const plan = () => [...planRequests({ routes: ["/api/:chronicle/spells/:id"], chronicles: ["interlude"], idsOf })];
    expect(plan).toThrow('No ids known for "spells"');
  });

  it("reads the file format back", () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "l2api-")), "recording.gz");
    const lines = ["abc1234", `r1\tGET /a?b=c\t{"status":200}`, `r2\t/ä\t{"status":404}`];
    fs.writeFileSync(file, zlib.gzipSync(`${lines.join("\n")}\n`));
    const { commit, responses } = readRecording(file);
    fs.rmSync(path.dirname(file), { recursive: true });
    expect(commit).toBe("abc1234");
    expect([...responses].map(([key, json]) => [key, json.toString()])).toEqual([
      ["r1\tGET /a?b=c", '{"status":200}'],
      ["r2\t/ä", '{"status":404}'],
    ]);
  });
});
