/**
 * HTTP contract probe for the public API.
 *
 *   pnpm contract:record --base https://l2api.dev --golden tests/contract/production.json
 *   pnpm contract:check  --base http://127.0.0.1:8787 --golden tests/contract/local-hono.json
 *   pnpm contract:diff   tests/contract/local-hono.json tests/contract/production.json
 *
 * `record` requests every case in scripts/audit/contract-cases.ts and writes
 * a golden file. `check` requests them again and compares with a golden.
 * `diff` compares two golden files without any network access.
 *
 * Recorded per case: status, an allow-list of headers, whether an ETag is
 * present, and a body summary (SHA-256 + size for JSON and binary bodies,
 * plus `meta` / error objects so diffs stay readable). HTML bodies are only
 * classified, because framework error pages embed build ids.
 *
 * Requests are sequential with a delay (default 250 ms, i.e. 4 req/s) so a
 * run against production stays well under the WAF rate limit
 * (60 requests / 10 s per IP, docs/deployment.md).
 *
 * Protected preview deployments: set VERCEL_AUTOMATION_BYPASS_SECRET (the
 * project's "Protection Bypass for Automation" secret) and it is sent as the
 * `x-vercel-protection-bypass` header. Never commit the secret.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { execSync } from "node:child_process";
import { CONTRACT_CASES, type ContractCase } from "./contract-cases";

const HEADER_ALLOW_LIST = [
  "content-type",
  "cache-control",
  "access-control-allow-origin",
  "access-control-allow-methods",
  "access-control-allow-headers",
  "access-control-max-age",
  "allow",
  "location",
  "vary",
  "x-robots-tag",
] as const;

type BodySummary =
  | { kind: "empty" }
  | { kind: "html" }
  | { kind: "json"; sha256: string; size: number; summary: unknown }
  | { kind: "invalid-json"; sha256: string; size: number }
  | { kind: "binary"; sha256: string; size: number };

interface CaseResult {
  method: string;
  path: string;
  status: number;
  headers: Record<string, string>;
  etag: boolean;
  body: BodySummary;
}

interface Golden {
  meta: { base: string; recordedAt: string; commit: string | null; cases: number };
  results: Record<string, CaseResult>;
}

function sha256(buf: Buffer): string {
  return createHash("sha256").update(buf).digest("hex");
}

/** Small, human-readable fingerprint of a JSON body for diffs. */
function summarizeJson(value: unknown): unknown {
  if (value === null || typeof value !== "object") return value;
  const obj = value as Record<string, unknown>;
  if ("error" in obj) return obj; // error bodies are tiny: keep them whole
  const out: Record<string, unknown> = { keys: Object.keys(obj).sort() };
  if ("meta" in obj) out.meta = obj.meta;
  if (Array.isArray(obj.data)) out.dataLength = obj.data.length;
  return out;
}

function summarizeBody(method: string, contentType: string, buf: Buffer): BodySummary {
  if (method === "HEAD" || buf.length === 0) return { kind: "empty" };
  if (contentType.includes("text/html")) return { kind: "html" };
  if (contentType.includes("json")) {
    try {
      const parsed = JSON.parse(buf.toString("utf8"));
      return { kind: "json", sha256: sha256(buf), size: buf.length, summary: summarizeJson(parsed) };
    } catch {
      return { kind: "invalid-json", sha256: sha256(buf), size: buf.length };
    }
  }
  return { kind: "binary", sha256: sha256(buf), size: buf.length };
}

async function runCase(base: string, c: ContractCase): Promise<CaseResult> {
  const method = c.method ?? "GET";
  const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  const res = await fetch(new URL(c.path, base), {
    method,
    headers: {
      "User-Agent": "l2api-contract-probe",
      ...(bypass ? { "x-vercel-protection-bypass": bypass } : {}),
      ...c.headers,
    },
    redirect: "manual",
    signal: AbortSignal.timeout(30_000),
  });
  const headers: Record<string, string> = {};
  for (const name of HEADER_ALLOW_LIST) {
    const value = res.headers.get(name);
    if (value !== null) headers[name] = value;
  }
  const buf = Buffer.from(await res.arrayBuffer());
  return {
    method,
    path: c.path,
    status: res.status,
    headers,
    etag: res.headers.has("etag"),
    body: summarizeBody(method, res.headers.get("content-type") ?? "", buf),
  };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function probe(base: string, delayMs: number, only?: string): Promise<Golden> {
  const cases = CONTRACT_CASES.filter((c) => !only || c.id.includes(only));
  const results: Record<string, CaseResult> = {};
  for (const [i, c] of cases.entries()) {
    if (i > 0) await sleep(delayMs);
    try {
      results[c.id] = await runCase(base, c);
    } catch (err) {
      throw new Error(`case ${c.id} (${c.path}) failed: ${(err as Error).message}`);
    }
  }
  let commit: string | null = null;
  try {
    commit = execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    /* not a git checkout */
  }
  return {
    meta: { base, recordedAt: new Date().toISOString(), commit, cases: cases.length },
    results,
  };
}

/** Flattened field-by-field comparison: returns human-readable diff lines. */
function compare(expected: Golden, actual: Golden): string[] {
  const lines: string[] = [];
  const ids = new Set([...Object.keys(expected.results), ...Object.keys(actual.results)]);
  for (const id of [...ids].sort()) {
    const e = expected.results[id];
    const a = actual.results[id];
    if (!e || !a) {
      lines.push(`${id}: ${!e ? "missing in expected" : "missing in actual"}`);
      continue;
    }
    if (e.status !== a.status) lines.push(`${id}: status ${e.status} -> ${a.status}`);
    const names = new Set([...Object.keys(e.headers), ...Object.keys(a.headers)]);
    for (const n of [...names].sort()) {
      if (e.headers[n] !== a.headers[n]) {
        lines.push(`${id}: header ${n}: ${JSON.stringify(e.headers[n])} -> ${JSON.stringify(a.headers[n])}`);
      }
    }
    if (e.etag !== a.etag) lines.push(`${id}: etag present ${e.etag} -> ${a.etag}`);
    const eb = JSON.stringify(e.body);
    const ab = JSON.stringify(a.body);
    if (eb !== ab) lines.push(`${id}: body ${eb} -> ${ab}`);
  }
  return lines;
}

function parseArgs(argv: string[]) {
  const [command, ...rest] = argv;
  const flags: Record<string, string> = {};
  const positional: string[] = [];
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i];
    if (arg.startsWith("--")) {
      flags[arg.slice(2)] = rest[i + 1];
      i++;
    } else {
      positional.push(arg);
    }
  }
  return { command, flags, positional };
}

function readGolden(path: string): Golden {
  return JSON.parse(readFileSync(path, "utf8")) as Golden;
}

function reportDiff(lines: string[], label: string): void {
  if (lines.length === 0) {
    console.log(`OK: no differences (${label})`);
    return;
  }
  console.log(`${lines.length} difference(s) (${label}):`);
  for (const l of lines) console.log(`  - ${l}`);
  process.exitCode = 1;
}

async function main() {
  const { command, flags, positional } = parseArgs(process.argv.slice(2));
  const delay = Number(flags.delay ?? 250);

  if (command === "record" || command === "check") {
    const base = flags.base;
    const goldenPath = flags.golden;
    if (!base || !goldenPath) throw new Error("--base and --golden are required");
    const actual = await probe(base, delay, flags.only);
    if (command === "record") {
      mkdirSync(dirname(goldenPath), { recursive: true });
      writeFileSync(goldenPath, `${JSON.stringify(actual, null, 2)}\n`);
      console.log(`recorded ${actual.meta.cases} cases from ${base} -> ${goldenPath}`);
      return;
    }
    const expected = readGolden(goldenPath);
    if (flags.only) {
      for (const id of Object.keys(expected.results)) {
        if (!id.includes(flags.only)) delete expected.results[id];
      }
    }
    reportDiff(compare(expected, actual), `${base} vs ${goldenPath}`);
    return;
  }

  if (command === "diff") {
    const [a, b] = positional;
    if (!a || !b) throw new Error("usage: diff <expected.json> <actual.json>");
    reportDiff(compare(readGolden(a), readGolden(b)), `${a} vs ${b}`);
    return;
  }

  throw new Error("usage: contract-probe <record|check|diff> ...");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 2;
});
