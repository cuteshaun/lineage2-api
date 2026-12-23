import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getChronicleDataConfig } from "@l2api/core";
import { buildDataset, DATASET_FILES, manifestPath, verifyDataset } from "../scripts/data-manifest";
import {
  build,
  createRepository,
  DATASET,
  file,
  generate,
  read,
  removeRepository,
  repo,
  WORK,
  write,
} from "./fixtures/small-repository";

/**
 * The safe build and the source manifest, on a small throwaway repository. The
 * real dataset is checked by `pnpm verify:data`.
 */
beforeEach(createRepository);
afterEach(removeRepository);

describe("buildDataset", () => {
  it("finds no differences when nothing changed", async () => {
    const manifest = read("data/sources/interlude.json");
    expect(await build("[1]")).toEqual([]);
    expect(read(`${DATASET}/items.json`)).toBe("[1]");
    expect(read("data/sources/interlude.json")).toBe(manifest);
    expect(fs.readdirSync(file(WORK))).toEqual([]);
  });

  it("needs the flag for the first build of a chronicle", async () => {
    fs.rmSync(manifestPath(repo, "interlude"));
    fs.rmSync(file(DATASET), { recursive: true });
    expect(await build("[1]")).toContain("datapack: aCis_datapack/data/xml/items/1.xml is new");
    expect(fs.existsSync(file(DATASET))).toBe(false);
    expect(fs.existsSync(manifestPath(repo, "interlude"))).toBe(false);
  });

  it("names changed, missing and new sources and stops before parsing", async () => {
    write(file("datapack/aCis_datapack/data/xml/items/1.xml"), "changed");
    fs.rmSync(file("datapack/aCis_datapack/data/xml/skills/1.xml"));
    write(file("datapack/aCis_datapack/data/xml/npcs/2.xml"), "new");
    write(file("data/datapack/interlude/skillname-e.dat"), "changed");
    write(file("data/manual-fixes/interlude.json"), '{"items":{}}');
    write(file("public/icons/b.png"), "new");
    const parsers = vi.fn();
    const differences = await buildDataset({ chronicle: "interlude", repo, generate: parsers, updateManifest: false });
    expect(differences).toEqual([
      "datapack: aCis_datapack/data/xml/items/1.xml changed",
      "datapack: aCis_datapack/data/xml/npcs/2.xml is new",
      "datapack: aCis_datapack/data/xml/skills/1.xml is missing",
      "repository: data/datapack/interlude/skillname-e.dat changed",
      "repository: data/manual-fixes/interlude.json changed",
      "icons: files changed",
      "icons: sha256 changed",
    ]);
    expect(parsers).not.toHaveBeenCalled();
  });

  it("keeps dataset and manifest when the result differs, unless the difference is accepted", async () => {
    const manifest = read("data/sources/interlude.json");
    expect(await build("[2]")).toEqual(["dataset: items.json changed"]);
    expect(read(`${DATASET}/items.json`)).toBe("[1]");
    expect(read("data/sources/interlude.json")).toBe(manifest);

    expect(await build("[2]", true)).toEqual(["dataset: items.json changed"]);
    expect(read(`${DATASET}/items.json`)).toBe("[2]");
    expect(await build("[2]")).toEqual([]);
  });

  it("leaves the dataset as it was when a parser fails half-way", async () => {
    const failing = async () => {
      write(path.join(getChronicleDataConfig("interlude").generatedDir, "items.json"), "[2]");
      throw new Error("parser failed");
    };
    for (const updateManifest of [false, true]) {
      await expect(buildDataset({ chronicle: "interlude", repo, generate: failing, updateManifest })).rejects.toThrow("parser failed");
      expect(read(`${DATASET}/items.json`)).toBe("[1]");
      expect(read(`${DATASET}/npcs.json`)).toBe("[]");
      expect(fs.readdirSync(file(WORK))).toEqual([]);
    }
    expect(verifyDataset("interlude", repo)).toEqual([]);
  });

  it("repairs an edited dataset, but does not delete a file it does not know", async () => {
    write(file(`${DATASET}/items.json`), "[3]");
    expect(await build("[1]")).toEqual([]);
    expect(read(`${DATASET}/items.json`)).toBe("[1]");

    write(file(`${DATASET}/notes.txt`), "mine");
    await expect(build("[1]")).rejects.toThrow("notes.txt");
    expect(read(`${DATASET}/notes.txt`)).toBe("mine");
  });

  it("names the variable when the datapack is missing", async () => {
    vi.stubEnv("L2API_DATAPACK_INTERLUDE", file("nowhere"));
    await expect(build("[1]")).rejects.toThrow("Set L2API_DATAPACK_INTERLUDE");
  });
});

describe("two builds at the same time", () => {
  /** A build that has written its files and waits before the replacement until `resume` is called. */
  function pausedBuild(items: string, updateManifest: boolean) {
    let resume = () => {};
    const gate = new Promise<void>((resolve) => (resume = resolve));
    let result: Promise<string[]> | undefined;
    const paused = new Promise<void>((resolve) => {
      const parsers = async () => {
        await generate(items)();
        resolve();
        await gate;
      };
      result = buildDataset({ chronicle: "interlude", repo, generate: parsers, updateManifest });
    });
    return { paused, resume, result: result! };
  }

  it.each([
    { running: "an ordinary build", update: false, second: "an ordinary build", secondUpdate: false },
    { running: "an ordinary build", update: false, second: "an update of the manifest", secondUpdate: true },
    { running: "an update of the manifest", update: true, second: "an ordinary build", secondUpdate: false },
    { running: "an update of the manifest", update: true, second: "an update of the manifest", secondUpdate: true },
  ])("refuses $second during $running, which finishes undisturbed", async ({ update, secondUpdate }) => {
    const items = update ? "[2]" : "[1]";
    const first = pausedBuild(items, update);
    await first.paused;
    // The parsers of the second build would leave a dataset of one file.
    const parsers = vi.fn(async () => write(path.join(getChronicleDataConfig("interlude").generatedDir, "items.json"), "[3]"));
    await expect(buildDataset({ chronicle: "interlude", repo, generate: parsers, updateManifest: secondUpdate })).rejects.toThrow(
      `Another build is running (process ${process.pid})`
    );
    expect(parsers).not.toHaveBeenCalled();

    first.resume();
    expect(await first.result).toEqual(update ? ["dataset: items.json changed"] : []);
    expect(read(`${DATASET}/items.json`)).toBe(items);
    expect(fs.readdirSync(file(DATASET)).sort()).toEqual([...DATASET_FILES.interlude].sort());
    expect(verifyDataset("interlude", repo)).toEqual([]);
    expect(await build(items)).toEqual([]);
  });

  it("starts after a build whose process is gone, but not beside one that runs", async () => {
    const { pid } = spawnSync(process.execPath, ["--version"]);
    write(file(`${WORK}/${pid}-killed.lock`), "");
    write(file(`${WORK}/staging/${DATASET}/items.json`), "left behind");
    expect(await build("[1]")).toEqual([]);
    expect(fs.readdirSync(file(WORK))).toEqual([]);

    write(file(`${WORK}/${process.ppid}-other.lock`), "");
    write(file(`${WORK}/staging/${DATASET}/items.json`), "of the other build");
    await expect(build("[1]", true)).rejects.toThrow(`Another build is running (process ${process.ppid})`);
    expect(fs.readdirSync(file(WORK)).sort()).toEqual([`${process.ppid}-other.lock`, "staging"]);
    expect(read(`${WORK}/staging/${DATASET}/items.json`)).toBe("of the other build");
  });
});

describe("an incomplete dataset", () => {
  const oneFile = async () => write(path.join(getChronicleDataConfig("interlude").generatedDir, "items.json"), "[2]");

  it.each([false, true])("is refused by the build (accepting differences: %s)", async (updateManifest) => {
    const manifest = read("data/sources/interlude.json");
    await expect(buildDataset({ chronicle: "interlude", repo, generate: oneFile, updateManifest })).rejects.toThrow("dataset: npcs.json is missing");
    expect(read(`${DATASET}/items.json`)).toBe("[1]");
    expect(read("data/sources/interlude.json")).toBe(manifest);
    expect(verifyDataset("interlude", repo)).toEqual([]);
  });

  it("is refused for a file that no list knows", async () => {
    const parsers = async () => {
      await generate("[1]")();
      write(path.join(getChronicleDataConfig("interlude").generatedDir, "extra.json"), "[]");
    };
    await expect(buildDataset({ chronicle: "interlude", repo, generate: parsers, updateManifest: true })).rejects.toThrow("dataset: extra.json is new");
    expect(verifyDataset("interlude", repo)).toEqual([]);
  });

  it("fails the verification even if the manifest agrees with it", () => {
    fs.rmSync(file(`${DATASET}/npcs.json`));
    const manifest = JSON.parse(read("data/sources/interlude.json"));
    delete manifest.dataset["npcs.json"];
    write(file("data/sources/interlude.json"), JSON.stringify(manifest));
    expect(verifyDataset("interlude", repo)).toEqual(["dataset: npcs.json is missing"]);
  });
});

describe("a link or another special file", () => {
  const refusal = (name: string) => `Only regular files and folders are supported, not links or devices: ${file(name)}`;

  /** Puts a link in the place of a file or folder, or where there was none. */
  function link(name: string) {
    if (fs.existsSync(file(name))) fs.renameSync(file(name), file("elsewhere"));
    else write(file("elsewhere"), "linked");
    fs.symlinkSync(file("elsewhere"), file(name));
  }

  it.each([
    { what: "an additional file of the dataset", name: `${DATASET}/extra.json` },
    { what: "the dataset itself", name: DATASET },
    { what: "an icon", name: "public/icons/b.png" },
    { what: "a client file", name: "data/datapack/interlude/skillname-e.dat" },
    { what: "a parser", name: "scripts/parse-items.ts" },
    { what: "a file of the datapack", name: "datapack/aCis_datapack/data/xml/items/2.xml" },
  ])("instead of $what is refused and stays where it is", async ({ name }) => {
    link(name);
    const before = fs.readdirSync(file(DATASET));
    for (const updateManifest of [false, true]) {
      await expect(build("[1]", updateManifest)).rejects.toThrow(refusal(name));
    }
    expect(fs.lstatSync(file(name)).isSymbolicLink()).toBe(true);
    expect(fs.readdirSync(file(DATASET))).toEqual(before);
    // The verification runs without the datapack.
    if (!name.startsWith("datapack/")) expect(() => verifyDataset("interlude", repo)).toThrow(refusal(name));
  });

  it("is noticed even if there is nothing to read", async () => {
    const name = `${DATASET}/extra.json`;
    expect(spawnSync("mkfifo", [file(name)]).status).toBe(0);
    expect(() => verifyDataset("interlude", repo)).toThrow(refusal(name));

    fs.rmSync(file(name));
    fs.symlinkSync(file("nowhere"), file(name));
    expect(() => verifyDataset("interlude", repo)).toThrow(refusal(name));

    // The dataset itself is a broken link.
    fs.rmSync(file(DATASET), { recursive: true });
    fs.symlinkSync(file("nowhere"), file(DATASET));
    expect(() => verifyDataset("interlude", repo)).toThrow(refusal(DATASET));
    await expect(build("[1]")).rejects.toThrow(refusal(DATASET));
    expect(fs.lstatSync(file(DATASET)).isSymbolicLink()).toBe(true);
  });
});

/** Root may do everything, so there it would be no test. */
describe.skipIf(process.getuid?.() === 0)("without permission", () => {
  it("the manifest does not count as missing", async () => {
    fs.chmodSync(file("data/sources"), 0);
    await expect(build("[1]")).rejects.toThrow("EACCES");
    expect(() => verifyDataset("interlude", repo)).toThrow("EACCES");
  });

  it("the datapack does not count as missing", async () => {
    write(file("disk/datapack/1.xml"), "source");
    vi.stubEnv("L2API_DATAPACK_INTERLUDE", file("disk/datapack"));
    fs.chmodSync(file("disk"), 0);
    await expect(build("[1]")).rejects.toThrow("EACCES");
  });

  it("the dataset and the backup of a killed build do not count as missing", () => {
    fs.chmodSync(file("data/generated"), 0);
    expect(() => verifyDataset("interlude", repo)).toThrow("EACCES");

    fs.chmodSync(file("data/generated"), 0o755);
    fs.rmSync(file(DATASET), { recursive: true });
    fs.chmodSync(file(WORK), 0);
    expect(() => verifyDataset("interlude", repo)).toThrow("EACCES");
  });
});

describe("verifyDataset", () => {
  it("finds edited, missing and extra dataset files and changed parsers without the datapack", () => {
    fs.rmSync(file("datapack"), { recursive: true });
    expect(verifyDataset("interlude", repo)).toEqual([]);

    write(file(`${DATASET}/items.json`), "[1] ");
    fs.rmSync(file(`${DATASET}/npcs.json`));
    write(file(`${DATASET}/extra.json`), "[]");
    write(file("scripts/parse-items.ts"), "// parser, changed");
    write(file("node_modules/fast-xml-parser/package.json"), '{"version":"2.0.0"}');
    expect(verifyDataset("interlude", repo)).toEqual([
      "parsers: fast-xml-parser changed",
      "parsers: scripts/parse-items.ts changed",
      "dataset: extra.json is new",
      "dataset: items.json changed",
      "dataset: npcs.json is missing",
    ]);
  });
});

it("parsers take every path from chronicle-sources, because the manifest records only those", () => {
  const scripts = path.join(__dirname, "../scripts");
  for (const name of fs.readdirSync(scripts).filter((f) => f.startsWith("parse-"))) {
    expect(fs.readFileSync(path.join(scripts, name), "utf-8"), name).not.toMatch(/process\.cwd|__dirname|import\.meta/);
  }
});
