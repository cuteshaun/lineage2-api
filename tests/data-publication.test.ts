import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildDataset, verifyDataset } from "../scripts/data-manifest";
import { exists, UnfinishedReplacement } from "../scripts/data-publication";
import {
  build,
  createRepository,
  DATASET,
  file,
  generate,
  MANIFEST,
  read,
  removeRepository,
  repo,
  WORK,
  write,
} from "./fixtures/small-repository";

/**
 * What is left of dataset and manifest when a build is killed, or when it
 * cannot finish the replacement. items.json holds "[1]" before and "[2]" after.
 */
beforeEach(createRepository);
afterEach(() => {
  vi.restoreAllMocks();
  removeRepository();
});

interface State {
  dataset: Record<string, string> | null;
  manifest: string | null;
}

/** Dataset and manifest as they are on disk. */
const state = (): State => ({
  dataset: fs.existsSync(file(DATASET))
    ? Object.fromEntries(fs.readdirSync(file(DATASET)).sort().map((name) => [name, read(`${DATASET}/${name}`)]))
    : null,
  manifest: fs.existsSync(file(MANIFEST)) ? read(MANIFEST) : null,
});

/** The states from which a replacement can start. */
const STARTS: Record<string, (state: State) => State> = {
  "a dataset": (complete) => complete,
  "an edited dataset": ({ dataset, manifest }) => ({ dataset: { ...dataset, "items.json": "[1,1]" }, manifest }),
  "a dataset without its manifest": ({ dataset }) => ({ dataset, manifest: null }),
  "a manifest without its dataset": ({ manifest }) => ({ dataset: null, manifest }),
  "no dataset at all": () => ({ dataset: null, manifest: null }),
};

/** Makes the repository look like `start`, without any traces of earlier builds. */
function reset(start: State): void {
  for (const name of [DATASET, MANIFEST, WORK]) fs.rmSync(file(name), { recursive: true, force: true });
  for (const [name, content] of Object.entries(start.dataset ?? {})) write(file(`${DATASET}/${name}`), content);
  if (start.manifest !== null) write(file(MANIFEST), start.manifest);
}

const update = () => build("[2]", true);
/** Puts back what the manifest says, for example after an edit by hand. */
const ordinary = () => build("[1]");
const failingUpdate = () => {
  const generate = () => Promise.reject(new Error("parser failed"));
  return buildDataset({ chronicle: "interlude", repo, generate, updateManifest: true });
};

/** Builds that replace nothing. After a killed build they must not lose anything either. */
const FRUITLESS: Record<string, () => Promise<void>> = {
  "fails in a parser": async () => {
    await expect(failingUpdate()).rejects.toThrow("parser failed");
  },
  "stops at a changed source": async () => {
    write(file("public/icons/a.png"), "changed");
    expect(await build("[3]")).toContain("icons: sha256 changed");
    write(file("public/icons/a.png"), "icon");
  },
  "has no datapack": async () => {
    vi.stubEnv("L2API_DATAPACK_INTERLUDE", file("nowhere"));
    await expect(build("[3]", true)).rejects.toThrow("Datapack not found");
    vi.stubEnv("L2API_DATAPACK_INTERLUDE", file("datapack"));
  },
};

// --- Killing a build ---

const real = { ...fs };
const changes = fs as unknown as Record<string, (...args: unknown[]) => unknown>;
const { pid: endedProcess } = spawnSync(process.execPath, ["--version"]);

/** Leaves a change half done, if it is one that takes more than one step. */
function halfDone(name: string, [first, second]: unknown[]): void {
  const target = String(first);
  if (name === "writeFileSync") real.writeFileSync(target, String(second).slice(0, String(second).length / 2));
  if (name === "copyFileSync") real.writeFileSync(String(second), real.readFileSync(target).subarray(0, 20));
  if (name === "rmSync" && fs.existsSync(target) && fs.statSync(target).isDirectory()) {
    const files = fs.readdirSync(target, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
    for (const entry of files.slice(0, Math.ceil(files.length / 2))) real.rmSync(path.join(entry.parentPath, entry.name));
  }
}

/** All that the parsers write goes to the staging folder, so it is enough to kill the build at one of their files. */
const byParsers = (name: string, target: unknown) =>
  (name === "mkdirSync" || name === "writeFileSync") && String(target).startsWith(file(`${WORK}/staging/${DATASET}`));

/**
 * Runs a build like a process that is killed at its nth change of the file
 * system: that one is left half done, and no other follows. Returns false if
 * the build was over before.
 */
async function killAt(n: number, run: () => Promise<unknown>): Promise<boolean> {
  let count = 0;
  let parsers = false;
  for (const name of ["mkdirSync", "writeFileSync", "copyFileSync", "cpSync", "renameSync", "rmSync"]) {
    const original = changes[name];
    vi.spyOn(changes, name).mockImplementation((...args) => {
      if (count < n && byParsers(name, args[0])) {
        if (parsers) return original(...args);
        parsers = true;
      }
      count++;
      if (count === n) halfDone(name, args);
      if (count >= n) throw new Error("killed");
      return original(...args);
    });
  }
  vi.spyOn(console, "warn").mockImplementation(() => {});
  await run().catch(() => {});
  vi.restoreAllMocks();
  // This process lives on, so its lock gets the id of one that is really gone.
  const locks = fs.existsSync(file(WORK)) ? fs.readdirSync(file(WORK)).filter((name) => name.endsWith(".lock")) : [];
  for (const name of locks) fs.renameSync(file(`${WORK}/${name}`), file(`${WORK}/${endedProcess}-killed.lock`));
  return count >= n;
}

/** For the tests that kill dozens of builds, on a slow or busy disk. */
const MANY = { timeout: 60_000 };

describe("a build that is killed", () => {
  it.each([
    { start: "a dataset", run: update, next: "fails in a parser" },
    { start: "a dataset", run: update, next: "stops at a changed source" },
    { start: "a dataset", run: update, next: "has no datapack" },
    { start: "an edited dataset", run: ordinary, next: "fails in a parser" },
    { start: "a dataset without its manifest", run: update, next: "fails in a parser" },
    { start: "a manifest without its dataset", run: update, next: "fails in a parser" },
    { start: "no dataset at all", run: update, next: "fails in a parser" },
  ])("at any point, starting with $start: all is back or all is new after a build that $next", MANY, async ({ start, run, next }) => {
    const before = STARTS[start](state());
    reset(before);
    await run();
    const after = state();
    expect(after).not.toEqual(before);

    let withoutDataset = 0;
    for (let n = 1; ; n++) {
      reset(before);
      if (!(await killAt(n, run))) break;
      if (state().dataset === null) withoutDataset++;
      vi.spyOn(console, "warn").mockImplementation(() => {});
      await FRUITLESS[next]();
      expect([before, after], `killed at change ${n}`).toContainEqual(state());
      expect(fs.readdirSync(file(WORK)), `killed at change ${n}`).toEqual([]);
    }
    expect(withoutDataset).toBeGreaterThan(0); // the dangerous moment was among them
  });

  it.each(["a dataset", "a manifest without its dataset", "no dataset at all"])("again while it repairs what the first one left, starting with %s: all is back", MANY, async (start) => {
    const before = STARTS[start](state());
    // As far as a replacement gets without its dataset: the new manifest is in place.
    let last = 0;
    reset(before);
    for (let n = 1; await killAt(n, update); n++) {
      if (state().dataset === null && state().manifest !== before.manifest) last = n;
      reset(before);
    }
    for (let n = 1; ; n++) {
      reset(before);
      await killAt(last, update);
      expect(state().dataset).toBeNull();
      expect(state().manifest).not.toBe(before.manifest);
      const killed = await killAt(n, failingUpdate);
      vi.spyOn(console, "warn").mockImplementation(() => {});
      await expect(failingUpdate()).rejects.toThrow("parser failed");
      expect(state(), `killed at change ${n}`).toEqual(before);
      expect(fs.readdirSync(file(WORK)), `killed at change ${n}`).toEqual([]);
      if (!killed) break;
    }
  });

  it("for real, between the two renames: the next build puts the old state back and says so", MANY, async () => {
    const before = state();
    const { signal } = spawnSync(process.execPath, ["--import", "tsx", path.join(__dirname, "fixtures/killed-build.ts"), repo]);
    expect(signal).toBe("SIGKILL");
    expect(state()).toEqual({ ...before, dataset: null });
    expect(verifyDataset("interlude", repo)).toContain("dataset: items.json is missing");
    expect(verifyDataset("interlude", repo).at(-1)).toContain("the next `pnpm build:data` puts the old one back");

    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await FRUITLESS["has no datapack"]();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("The last build was killed"));
    expect(state()).toEqual(before);
    expect(verifyDataset("interlude", repo)).toEqual([]);
    expect(fs.readdirSync(file(WORK))).toEqual([]);
  });

  it("deletes nothing if only a person can tell which dataset is right", async () => {
    write(file(`${WORK}/previous-interlude/dataset/items.json`), "[0]");
    fs.rmSync(file(`${DATASET}/npcs.json`));
    const before = state();
    const failure = await update().catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(UnfinishedReplacement);
    expect(String(failure)).toContain("Delete the wrong one and start the build again.");
    expect(state()).toEqual(before);
    expect(read(`${WORK}/previous-interlude/dataset/items.json`)).toBe("[0]");
  });
});

describe("a replacement that fails", () => {
  /** Lets every rename to one of these targets fail. */
  function denyRenamesTo(target: string) {
    vi.spyOn(fs, "renameSync").mockImplementation((from, to) => {
      if (String(to).startsWith(file(target))) throw new Error("EACCES: permission denied");
      real.renameSync(from, to);
    });
  }

  it.each([
    { what: "the old dataset cannot be moved away", target: `${WORK}/previous-interlude/dataset` },
    { what: "the new manifest cannot be written", target: MANIFEST },
  ])("because $what: dataset and manifest stay as they were", async ({ target }) => {
    const before = state();
    denyRenamesTo(target);
    await expect(update()).rejects.toThrow("EACCES");
    expect(state()).toEqual(before);
    expect(fs.readdirSync(file(WORK))).toEqual([]);

    vi.restoreAllMocks();
    expect(await update()).toEqual(["dataset: items.json changed"]);
    expect(verifyDataset("interlude", repo)).toEqual([]);
  });

  it("because the new dataset cannot be moved in: dataset and manifest are put back", async () => {
    const before = state();
    let denied = false;
    vi.spyOn(fs, "renameSync").mockImplementation((from, to) => {
      if (!denied && to === file(DATASET)) {
        denied = true;
        expect(state().manifest).not.toBe(before.manifest); // already replaced at this point
        throw new Error("EACCES: only once");
      }
      real.renameSync(from, to);
    });
    await expect(update()).rejects.toThrow("EACCES: only once");
    expect(state()).toEqual(before);
    expect(fs.readdirSync(file(WORK))).toEqual([]);
  });

  it("and cannot be undone: the error says where the old files are, and a later build puts them back", async () => {
    const before = state();
    denyRenamesTo(DATASET);
    for (const reason of ["The replacement failed (Error: EACCES", "A build was killed"]) {
      const failure = await update().catch((error: unknown) => error);
      expect(failure).toBeInstanceOf(UnfinishedReplacement);
      expect(String(failure)).toContain(reason);
      expect(String(failure)).toContain(`They are in ${file(`${WORK}/previous-interlude`)}`);
      expect(state().dataset).toBeNull();
    }

    vi.restoreAllMocks();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(failingUpdate()).rejects.toThrow("parser failed");
    expect(state()).toEqual(before);
  });

  it("only while it tidies up: the new dataset counts, and the next build does the rest", async () => {
    denyRenamesTo(`${WORK}/staging`);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await update()).toEqual(["dataset: items.json changed"]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("The next build does it."));
    expect(fs.readdirSync(file(WORK))).toEqual(["previous-interlude"]);

    vi.restoreAllMocks();
    const after = state();
    expect(await build("[2]")).toEqual([]);
    expect(state()).toEqual(after);
    expect(fs.readdirSync(file(WORK))).toEqual([]);
  });
});

describe("exists", () => {
  it("says no only if there is certainly nothing", () => {
    expect(exists(file(DATASET))).toBe(true);
    expect(exists(file("nowhere"))).toBe(false);
    expect(exists(file("nowhere/at/all"))).toBe(false);

    fs.symlinkSync("nowhere", file("broken link"));
    expect(exists(file("broken link"))).toBe(true);
    fs.symlinkSync("loop", file("loop"));
    expect(() => exists(file("loop/items.json"))).toThrow("ELOOP");
    expect(() => exists(file(`${MANIFEST}/items.json`))).toThrow("ENOTDIR");
  });
});

/** What is there but cannot be examined must not count as missing: it would be deleted or replaced. */
describe("a build that cannot examine what is there", () => {
  const BACKUP = `${WORK}/previous-interlude`;

  /** The moments at which a killed update leaves a backup behind. */
  const MOMENTS: Record<string, () => boolean> = {
    "while there was no dataset": () => state().dataset === null,
    "right after the new dataset went in": () => state().dataset?.["items.json"] === "[2]" && fs.existsSync(file(BACKUP)),
  };

  /**
   * Kills an update in every way that ends in this moment. Each time
   * `failingBuild` follows, and the build after that has to repair everything.
   */
  async function afterEveryKill(moment: string, failingBuild: () => Promise<void>) {
    const before = state();
    await update();
    const after = state();
    expect(after).not.toEqual(before);
    const repaired = moment === "while there was no dataset" ? before : after;
    let kills = 0;
    for (let n = 1; ; n++) {
      reset(before);
      if (!(await killAt(n, update))) break;
      if (!MOMENTS[moment]()) continue;
      kills++;
      vi.spyOn(console, "warn").mockImplementation(() => {});
      await failingBuild();
      await expect(failingUpdate()).rejects.toThrow("parser failed");
      expect(state(), `killed at change ${n}`).toEqual(repaired);
      expect(fs.readdirSync(file(WORK)), `killed at change ${n}`).toEqual([]);
    }
    expect(kills).toBeGreaterThan(0);
    reset(before);
  }

  /** Root may do everything, so there these would be no tests. */
  describe.skipIf(process.getuid?.() === 0)("for lack of permission", () => {
    /** No permission at all, and a folder that can be listed and moved, but not entered. */
    const MODES = [0o000, 0o600];

    async function withoutPermission(folder: string, moment: string) {
      for (const mode of MODES) {
        await afterEveryKill(moment, async () => {
          const left = state();
          fs.chmodSync(file(folder), mode);
          await expect(update()).rejects.toThrow("EACCES");
          fs.chmodSync(file(folder), 0o755);
          expect(state()).toEqual(left);
        });
      }
    }

    it.each([
      { folder: BACKUP, moment: "while there was no dataset" },
      { folder: "data/sources", moment: "while there was no dataset" },
      { folder: "data/generated", moment: "while there was no dataset" },
      { folder: "data/generated", moment: "right after the new dataset went in" },
      { folder: DATASET, moment: "right after the new dataset went in" },
      { folder: "data/sources", moment: "right after the new dataset went in" },
      { folder: BACKUP, moment: "right after the new dataset went in" },
    ])("for $folder, after one that was killed $moment: changes nothing, and the next one with permission repairs all", MANY, ({ folder, moment }) =>
      withoutPermission(folder, moment)
    );

    it("for a backup that has no manifest, because there was none: changes nothing either", MANY, async () => {
      fs.rmSync(file(MANIFEST));
      await withoutPermission(BACKUP, "while there was no dataset");
    });

    it.each([
      { folder: "data/sources", when: "from the start" },
      { folder: "data/sources", when: "once the parsers are done" },
      { folder: "data/generated", when: "from the start" },
      { folder: "data/generated", when: "once the parsers are done" },
    ])("for $folder $when: replaces nothing, and the next one with permission works", async ({ folder, when }) => {
      const before = state();
      for (const mode of MODES) {
        const parsers = async () => {
          await generate("[2]")();
          fs.chmodSync(file(folder), mode);
        };
        if (when === "from the start") fs.chmodSync(file(folder), mode);
        await expect(buildDataset({ chronicle: "interlude", repo, generate: parsers, updateManifest: true })).rejects.toThrow("EACCES");
        fs.chmodSync(file(folder), 0o755);
        expect(state()).toEqual(before);
        expect(fs.readdirSync(file(WORK))).toEqual([]);
        expect(await ordinary()).toEqual([]);
        expect(state()).toEqual(before);
      }
      expect(await update()).toEqual(["dataset: items.json changed"]);
      expect(verifyDataset("interlude", repo)).toEqual([]);
    });
  });

  describe("because the disk fails", () => {
    /**
     * Runs a build whose nth look at dataset, manifest or backup fails. It has
     * to stop there. Returns false if it was over before.
     */
    async function failAtLook(n: number, run: () => Promise<unknown>): Promise<boolean> {
      let count = 0;
      const spies = ["lstatSync", "readdirSync", "existsSync"].map((name) => {
        const original = changes[name];
        return vi.spyOn(changes, name).mockImplementation((...args) => {
          const isLook = [DATASET, MANIFEST, BACKUP, `${BACKUP}/dataset`].some((place) => args[0] === file(place));
          if (!isLook || ++count !== n) return original(...args);
          if (name === "existsSync") return false; // its answer to every error
          throw new Error("EIO: i/o error");
        });
      });
      const failure = await run().catch((error: unknown) => error);
      for (const spy of spies) spy.mockRestore();
      if (count < n) return false;
      expect(String(failure), `look ${n}`).toContain("EIO");
      return true;
    }

    it("at any look of an update: replaces nothing", async () => {
      const before = state();
      for (let look = 1; await failAtLook(look, update); look++) {
        expect(state(), `look ${look}`).toEqual(before);
        expect(fs.readdirSync(file(WORK)), `look ${look}`).toEqual([]);
      }
      expect(state()).not.toEqual(before); // no look failed any more
    });

    it.each(Object.keys(MOMENTS))("at any look, after one that was killed %s: the next one repairs all", MANY, async (moment) => {
      for (let look = 1, more = true; more; look++) {
        more = false;
        await afterEveryKill(moment, async () => {
          if (await failAtLook(look, failingUpdate)) more = true;
        });
      }
    });
  });
});
