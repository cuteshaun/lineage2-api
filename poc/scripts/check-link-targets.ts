/**
 * For explorer paths that have no static page, ask the API (in-process)
 * whether the entity exists, to tell "missing page" from "dead link".
 *   tsx --tsconfig poc/api/tsconfig.json poc/scripts/check-link-targets.ts <paths.json>
 */
import { readFileSync } from "node:fs";
import app from "../api/src/app";

async function main() {
  const paths: string[] = JSON.parse(readFileSync(process.argv[2], "utf8"));
  const status: Record<string, Record<number, number>> = {};
  const samples: Record<string, string[]> = {};
  for (const p of paths) {
    const type = p.replace(/\d+/g, "{id}");
    const res = await app.request(`/api${p}`);
    const bucket = (status[type] ??= {});
    bucket[res.status] = (bucket[res.status] ?? 0) + 1;
    if (res.status === 200 && (samples[type] ??= []).length < 4) {
      const body = (await res.json()) as { data: Record<string, unknown> };
      samples[type].push(`${p}: ${String(body.data.name)} [${String(body.data.npcType ?? body.data.type ?? "")}]`);
    }
  }
  console.log(JSON.stringify({ status, samples }, null, 2));
}

main();
