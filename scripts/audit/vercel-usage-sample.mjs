// Samples live function usage for the whole Vercel team, broken down by
// project, route, cold/warm start and user agent.
//
//   node scripts/audit/vercel-usage-sample.mjs [--since 25m] [--out file.json]
//
// Needs a logged-in Vercel CLI (`npx vercel login`). On Hobby, function
// metrics only reach back 30 minutes (older data needs Observability Plus),
// so this measures a recent window, not the billing period. Run it several
// times (or before and after a change) to compare. Read-only.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const since = flag("since", "25m");
const outFile = flag("out", null);

function query(metric, aggregation, groupBy, limit = 25) {
  const cli = ["-y", "vercel@latest", "metrics", metric, "--aggregation", aggregation, "--all", "--since", since, "--json", "--limit", String(limit)];
  for (const g of groupBy) cli.push("--group-by", g);
  let raw;
  try {
    raw = execFileSync("npx", cli, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 * 1024 * 1024 });
  } catch (err) {
    raw = err.stdout ?? "";
  }
  const j = JSON.parse(raw || "{}");
  if (j.error) throw new Error(`${metric}: ${j.error.code} — ${j.error.message}`);
  const valueKey = Object.keys(j.summary?.[0] ?? {}).find((k) => k.startsWith("vercel_"));
  return { window: [j.query?.startTime, j.query?.endTime], rows: (j.summary ?? []).map((r) => ({ ...r, value: r[valueKey] })) };
}

const CPU = "vercel.function_invocation.function_cpu_time_ms";
const COUNT = "vercel.function_invocation.count";
const report = {};

const byProject = query(CPU, "sum", ["projectName"]);
const countByProject = query(COUNT, "count", ["projectName"]);
report.window = byProject.window;
report.projects = byProject.rows.map((r) => ({
  project: r.projectName,
  cpuMs: Math.round(r.value),
  invocations: countByProject.rows.find((c) => c.projectName === r.projectName)?.value ?? 0,
}));

const startCpu = query(CPU, "sum", ["projectName", "functionStartType"]).rows;
const startCount = query(COUNT, "count", ["projectName", "functionStartType"]).rows;
report.startTypes = startCpu.map((r) => ({
  project: r.projectName,
  start: r.functionStartType,
  cpuMs: Math.round(r.value),
  invocations: startCount.find((c) => c.projectName === r.projectName && c.functionStartType === r.functionStartType)?.value ?? 0,
}));

const routeCpu = query(CPU, "sum", ["projectName", "route"], 30).rows;
const routeCount = query(COUNT, "count", ["projectName", "route"], 30).rows;
report.routes = routeCpu.map((r) => ({
  project: r.projectName,
  route: r.route,
  cpuMs: Math.round(r.value),
  invocations: routeCount.find((c) => c.projectName === r.projectName && c.route === r.route)?.value ?? 0,
}));

report.userAgents = query(COUNT, "count", ["projectName", "clientUserAgent"], 20).rows.map((r) => ({
  project: r.projectName,
  userAgent: (r.clientUserAgent ?? "").slice(0, 90),
  invocations: r.value,
}));

const pad = (s, n) => String(s).padEnd(n).slice(0, n);
const num = (v, n) => String(v).padStart(n);
console.log(`window: ${report.window[0]} → ${report.window[1]}\n`);
console.log("project                    cpu ms   invocations   ms/inv");
for (const p of report.projects) console.log(`${pad(p.project, 24)} ${num(p.cpuMs, 8)} ${num(p.invocations, 13)} ${num(p.invocations ? (p.cpuMs / p.invocations).toFixed(1) : "-", 8)}`);
console.log("\nstart type");
for (const s of report.startTypes) console.log(`${pad(s.project, 24)} ${pad(s.start, 8)} ${num(s.cpuMs, 8)} ms ${num(s.invocations, 6)} inv`);
console.log("\nroutes (by CPU)");
for (const r of report.routes) console.log(`${pad(r.project, 24)} ${pad(r.route, 42)} ${num(r.cpuMs, 8)} ms ${num(r.invocations, 6)} inv`);
console.log("\nuser agents (by invocations)");
for (const u of report.userAgents) console.log(`${pad(u.project, 24)} ${num(u.invocations, 6)}  ${u.userAgent}`);
if (outFile) writeFileSync(outFile, JSON.stringify(report, null, 2));
