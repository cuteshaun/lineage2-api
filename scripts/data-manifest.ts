/**
 * The source manifest of a chronicle, `data/sources/<chronicle>.json`: what a
 * dataset was built from and what the build produced.
 *
 * It holds a SHA-256 for every file below the source paths, for the parser
 * code and for each generated file. `buildDataset` replaces a dataset only
 * when all of them match, or when the caller accepts the differences.
 * `verifyDataset` repeats the check without the datapack, so CI notices an
 * edited dataset and a parser that changed without a rebuild.
 *
 * Never edit a manifest by hand: `pnpm build:data --update-manifest` writes it.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getChronicleDataConfig, type Chronicle } from "@l2api/core";
import { getChronicleSources, getDatapack } from "./chronicle-sources";
import { exists, lockBuilds, publish, recover, type Places } from "./data-publication";

/** File path (or name) → SHA-256 (or version). */
type Entries = Record<string, string>;

export interface Manifest {
  chronicle: Chronicle;
  /** Which datapack it is and where it came from. */
  source: string;
  /** Source files of the datapack, relative to its folder. It is not in the repository. */
  datapack: Entries;
  /** Source files in the repository: client files and manual overrides. */
  repository: Entries;
  /** The icon files, as their number and one digest over names and contents. */
  icons: Entries;
  /** The code that turns the sources into the dataset, and the library that reads the XML. */
  parsers: Entries;
  /** The generated files. */
  dataset: Entries;
  /** What the accepted build ran on. For information: other versions are fine if the results match. */
  toolchain: Entries;
}

const COMPARED = ["datapack", "repository", "icons", "parsers", "dataset"] as const;

/**
 * The files of a complete dataset. A build that writes fewer or others is
 * refused, also when it may change the manifest.
 */
export const DATASET_FILES: Record<Chronicle, readonly string[]> = {
  interlude: [
    "armor-sets.json", "buylists.json", "classes.json", "drops.json", "hennas.json", "huntingzones.json",
    "items.json", "multisells.json", "npcs.json", "questname.json", "quests.json", "recipes.json",
    "regions.json", "skills.json", "spawns.json", "spellbooks.json",
  ],
};

export function manifestPath(repo: string, chronicle: Chronicle): string {
  return path.join(repo, "data/sources", `${chronicle}.json`);
}

function placesOf(repo: string, chronicle: Chronicle): Places {
  const work = path.join(repo, "data/.build");
  return {
    dataset: path.join(repo, "data/generated", chronicle),
    manifest: manifestPath(repo, chronicle),
    work,
    staging: path.join(work, "staging"),
    previous: path.join(work, `previous-${chronicle}`),
  };
}

function readManifest(repo: string, chronicle: Chronicle): Manifest {
  const file = manifestPath(repo, chronicle);
  if (exists(file)) return JSON.parse(fs.readFileSync(file, "utf-8"));
  // The first build of a chronicle: everything is new.
  return { chronicle, source: "", datapack: {}, repository: {}, icons: {}, parsers: {}, dataset: {}, toolchain: {} };
}

/** One line per entry that was changed, added or removed. */
export function compareManifests(expected: Manifest, actual: Manifest): string[] {
  const lines = expected.source === actual.source ? [] : ["source: the description changed"];
  for (const section of COMPARED) {
    const before = expected[section];
    const after = actual[section];
    for (const name of [...new Set([...Object.keys(before), ...Object.keys(after)])].sort()) {
      if (before[name] === after[name]) continue;
      const what = !(name in after) ? "is missing" : !(name in before) ? "is new" : "changed";
      lines.push(`${section}: ${name} ${what}`);
    }
  }
  return lines;
}

/** One line per file that a complete dataset has more or less, worded like `compareManifests`. */
function compareWithComplete(chronicle: Chronicle, dataset: Entries): string[] {
  const files = DATASET_FILES[chronicle];
  return [
    ...files.filter((name) => !(name in dataset)).map((name) => `dataset: ${name} is missing`),
    ...Object.keys(dataset).filter((name) => !files.includes(name)).map((name) => `dataset: ${name} is new`),
  ];
}

// --- Describing files ---

function sha256(data: string | Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

/**
 * `target` itself, or every file below it. macOS leaves .DS_Store files behind.
 * Anything else, like a link, stops the build: a parser could read what no
 * checksum covers, and the next replacement would delete it.
 */
function listFiles(target: string): string[] {
  const entry = fs.lstatSync(target, { throwIfNoEntry: false });
  if (!entry) throw new Error(`Not found: ${target}`);
  if (entry.isFile()) return [target];
  if (!entry.isDirectory()) throw new Error(`Only regular files and folders are supported, not links or devices: ${target}`);
  return fs
    .readdirSync(target)
    .filter((name) => name !== ".DS_Store")
    .flatMap((name) => listFiles(path.join(target, name)))
    .sort();
}

function hashFiles(root: string, targets: string[]): Entries {
  return Object.fromEntries(
    targets
      .flatMap(listFiles)
      .map((file) => [path.relative(root, file).split(path.sep).join("/"), sha256(fs.readFileSync(file))])
  );
}

/** Every file of a dataset, or nothing if there is no dataset. */
function describeDataset(dataset: string): Entries {
  return exists(dataset) ? hashFiles(dataset, [dataset]) : {};
}

/** All source paths except the icons, split by where they are. */
function sourcePaths(chronicle: Chronicle, repo: string) {
  const { iconsDir, clientGrpFiles, ...rest } = getChronicleSources(chronicle, repo);
  const datapack = getDatapack(chronicle, repo);
  const all = [...Object.values(clientGrpFiles), ...Object.values(rest)].filter((p) => p !== undefined);
  const inDatapack = (p: string) => p.startsWith(datapack.dir + path.sep);
  return {
    iconsDir,
    datapack,
    datapackPaths: all.filter(inDatapack),
    repositoryPaths: [...all.filter((p) => !inDatapack(p)), path.join(repo, "data/manual-fixes", `${chronicle}.json`)],
  };
}

function describeDatapack(chronicle: Chronicle, repo: string): Pick<Manifest, "datapack"> {
  const { datapack, datapackPaths } = sourcePaths(chronicle, repo);
  // Not `exists`: the folder may be a link, and a broken one counts as missing.
  if (!fs.statSync(datapack.dir, { throwIfNoEntry: false })) {
    throw new Error(
      `Datapack not found: ${datapack.dir}\nSet ${datapack.envVar} to the folder of the local copy (docs/data-sources.md).`
    );
  }
  return { datapack: hashFiles(datapack.dir, datapackPaths) };
}

/** Everything the manifest can say without the datapack and the results. */
function describeRepository(chronicle: Chronicle, repo: string): Pick<Manifest, "source" | "repository" | "icons" | "parsers"> {
  const { datapack, iconsDir, repositoryPaths } = sourcePaths(chronicle, repo);
  const icons = Object.entries(hashFiles(iconsDir, [iconsDir]));
  const parsers = fs
    .readdirSync(path.join(repo, "scripts"))
    .filter((name) => /^parse-.+\.ts$/.test(name))
    .sort()
    .map((name) => path.join(repo, "scripts", name));
  return {
    source: datapack.source,
    repository: hashFiles(repo, repositoryPaths),
    icons: {
      files: String(icons.length),
      sha256: sha256(icons.map(([name, hash]) => `${hash}  ${name}\n`).join("")),
    },
    parsers: {
      ...hashFiles(repo, [...parsers, path.join(repo, "scripts/lib")]),
      "fast-xml-parser": packageVersion(repo, "fast-xml-parser"),
    },
  };
}

function packageVersion(repo: string, name: string): string {
  return JSON.parse(fs.readFileSync(path.join(repo, "node_modules", name, "package.json"), "utf-8")).version;
}

function describeToolchain(repo: string): Entries {
  return {
    node: process.versions.node,
    pnpm: /^pnpm\/(\S+)/.exec(process.env.npm_config_user_agent ?? "")?.[1] ?? "unknown",
    tsx: packageVersion(repo, "tsx"),
  };
}

// --- Building and verifying ---

/** Compares everything that is in the repository with the manifest. */
export function verifyDataset(chronicle: Chronicle, repo: string): string[] {
  const expected = readManifest(repo, chronicle);
  const places = placesOf(repo, chronicle);
  const dataset = describeDataset(places.dataset);
  const differences = compareManifests(expected, { ...expected, ...describeRepository(chronicle, repo), dataset });
  differences.push(...compareWithComplete(chronicle, dataset));
  if (!exists(places.dataset) && exists(places.previous)) {
    differences.push("dataset: a build was killed while it replaced the dataset; the next `pnpm build:data` puts the old one back, even without the datapack");
  }
  return [...new Set(differences)];
}

export interface BuildOptions {
  chronicle: Chronicle;
  /** Repository root. */
  repo: string;
  /** Writes all files of the dataset into `getChronicleDataConfig(chronicle).generatedDir`. */
  generate: () => Promise<void>;
  /** Accept every difference and record it in the manifest. */
  updateManifest: boolean;
}

/**
 * Builds a dataset in a staging folder, then replaces the current one as a
 * whole. Without `updateManifest` any difference from the manifest stops the
 * build and leaves the dataset as it was, like a failure does. Returns the
 * differences. Only one build runs at a time.
 */
export async function buildDataset({ chronicle, repo, generate, updateManifest }: BuildOptions): Promise<string[]> {
  const places = placesOf(repo, chronicle);
  const { staging } = places;
  const previousRoot = process.env.L2API_ROOT;
  // Nothing is read, written or deleted before this build is the only one.
  const unlock = lockBuilds(places.work);
  const cleanUp = () => {
    try {
      fs.rmSync(staging, { recursive: true, force: true });
    } catch (error) {
      console.warn(`[build-data] ${staging} could not be deleted. The next build does it. ${error}`);
    }
    unlock();
  };
  process.once("exit", cleanUp); // parsers end the process on a fatal error
  try {
    // What a killed build left behind: first the old dataset goes back, then its files go away.
    if (recover(places, DATASET_FILES[chronicle])) {
      console.warn("[build-data] The last build was killed. Dataset and manifest are back as they were before it.");
    }
    fs.rmSync(staging, { recursive: true, force: true });
    const expected = readManifest(repo, chronicle);

    // The sources first: a wrong datapack is easier to understand than its results.
    const sources = { ...describeRepository(chronicle, repo), ...describeDatapack(chronicle, repo) };
    const changedSources = compareManifests(expected, { ...expected, ...sources });
    if (changedSources.length > 0 && !updateManifest) return changedSources;

    // The parsers find the dataset and the manual overrides below L2API_ROOT, so
    // a copy of that part of the repository keeps them away from the real files.
    fs.cpSync(path.join(repo, "data/manual-fixes"), path.join(staging, "data/manual-fixes"), { recursive: true });
    process.env.L2API_ROOT = staging;
    const stagedDir = getChronicleDataConfig(chronicle).generatedDir;
    await generate();

    const actual: Manifest = {
      chronicle,
      ...sources,
      dataset: hashFiles(stagedDir, [stagedDir]),
      toolchain: describeToolchain(repo),
    };
    const incomplete = compareWithComplete(chronicle, actual.dataset);
    if (incomplete.length > 0) {
      throw new Error(`The build did not write a complete dataset (DATASET_FILES in data-manifest.ts):\n  ${incomplete.join("\n  ")}`);
    }
    const differences = compareManifests(expected, actual);
    if (differences.length > 0 && !updateManifest) return differences;

    refuseUnknownFiles(places.dataset, { ...expected.dataset, ...actual.dataset });
    const stagedManifest = path.join(staging, "manifest.json");
    fs.writeFileSync(stagedManifest, `${JSON.stringify(actual, null, 2)}\n`);
    publish({ dataset: stagedDir, manifest: updateManifest ? stagedManifest : undefined }, places);
    return differences;
  } finally {
    if (previousRoot === undefined) delete process.env.L2API_ROOT;
    else process.env.L2API_ROOT = previousRoot;
    cleanUp();
    process.off("exit", cleanUp);
  }
}

/** The old folder goes away as a whole, so it must not hold anything the build cannot write again. */
function refuseUnknownFiles(dataset: string, known: Entries): void {
  const unknown = Object.keys(describeDataset(dataset)).filter((name) => !(name in known));
  if (unknown.length > 0) {
    throw new Error(`Move these files out of ${dataset} first, the build does not know them: ${unknown.join(", ")}`);
  }
}
