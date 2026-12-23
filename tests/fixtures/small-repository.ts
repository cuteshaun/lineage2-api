/**
 * A throwaway repository for the tests of the data build: one small file per
 * source, and a dataset that was built from them. `repo` is its folder.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { vi } from "vitest";
import { getChronicleDataConfig } from "@l2api/core";
import { getChronicleSources } from "../../scripts/chronicle-sources";
import { buildDataset, DATASET_FILES } from "../../scripts/data-manifest";

export const DATASET = "data/generated/interlude";
export const MANIFEST = "data/sources/interlude.json";
/** The work folder of the build. */
export const WORK = "data/.build";

export let repo: string;

export const file = (name: string) => path.join(repo, name);
export const read = (name: string) => fs.readFileSync(file(name), "utf-8");
export function write(target: string, content: string) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}

/** Stands in for the parsers: writes every file of the dataset, `items` as items.json. */
export const generate = (items: string) => async () => {
  const { generatedDir } = getChronicleDataConfig("interlude");
  for (const name of DATASET_FILES.interlude) write(path.join(generatedDir, name), name === "items.json" ? items : "[]");
};
export const build = (items: string, updateManifest = false) =>
  buildDataset({ chronicle: "interlude", repo, generate: generate(items), updateManifest });

export async function createRepository() {
  repo = fs.mkdtempSync(path.join(os.tmpdir(), "l2api-"));
  vi.stubEnv("L2API_DATAPACK_INTERLUDE", file("datapack"));
  const { iconsDir, clientGrpFiles, ...rest } = getChronicleSources("interlude", repo);
  for (const source of [...Object.values(clientGrpFiles), ...Object.values(rest)] as string[]) {
    write(path.extname(source) ? source : path.join(source, "1.xml"), "source");
  }
  write(path.join(iconsDir, "a.png"), "icon");
  write(file("data/manual-fixes/interlude.json"), "{}");
  write(file("scripts/parse-items.ts"), "// parser");
  write(file("scripts/lib/ver413.ts"), "// decoder");
  for (const name of ["fast-xml-parser", "tsx"]) write(file(`node_modules/${name}/package.json`), '{"version":"1.0.0"}');
  await build("[1]", true);
}

export function removeRepository() {
  vi.unstubAllEnvs();
  spawnSync("chmod", ["-R", "u+rwx", repo]); // some tests take permissions away
  fs.rmSync(repo, { recursive: true, force: true });
}
