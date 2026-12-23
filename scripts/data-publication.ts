/**
 * Replaces a dataset so that a failure or a killed process cannot lose it. All
 * of this happens in the work folder `data/.build`, which Git ignores:
 *
 *   <process id>-<random>.lock   one build at a time
 *   staging/                     what the running build writes
 *   previous-<chronicle>/        what it replaces, until the new dataset is in place
 */
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/**
 * Makes this the only build that uses `work`, until the returned function is
 * called. Throws if another one is running.
 *
 * Every build adds its own file first and then looks for others, so of two
 * builds that start together at least one sees the other and gives up. A file
 * whose process is gone was left by a killed build and is removed. That never
 * hits a build that has just started, because no name is used twice.
 */
export function lockBuilds(work: string): () => void {
  fs.mkdirSync(work, { recursive: true });
  const own = path.join(work, `${process.pid}-${randomUUID()}.lock`);
  const unlock = () => {
    try {
      fs.rmSync(own, { force: true });
    } catch {
      // Harmless: it stops counting when this process ends.
    }
  };
  fs.writeFileSync(own, "");
  for (const name of fs.readdirSync(work)) {
    const other = path.join(work, name);
    if (!name.endsWith(".lock") || other === own) continue;
    const pid = Number.parseInt(name, 10);
    if (isRunning(pid)) {
      unlock();
      throw new Error(`Another build is running (process ${pid}). If that process is something else, delete ${other}`);
    }
    fs.rmSync(other, { force: true });
  }
  return unlock;
}

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0); // signal 0 sends nothing, it only asks
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM"; // running, but it belongs to another user
  }
}

/**
 * Whether there is anything at `target`. Unlike `fs.existsSync`, this throws if
 * it cannot tell, for example without permission: a dataset, a manifest or a
 * backup that is wrongly taken for missing gets lost.
 */
export function exists(target: string): boolean {
  return fs.lstatSync(target, { throwIfNoEntry: false }) !== undefined;
}

/** What a build replaces, and where it works. */
export interface Places {
  /** The folder of the dataset. */
  dataset: string;
  manifest: string;
  work: string;
  staging: string;
  previous: string;
}

/** The dataset is missing or incomplete, and the old one is still in `previous`. */
export class UnfinishedReplacement extends Error {}

/**
 * Puts a finished dataset in the place of the current one, together with its
 * manifest if there is a new one. If that fails, everything is put back.
 *
 * No call swaps two folders, so for a moment there is no dataset. That is the
 * sign of an unfinished replacement: `previous` is complete before anything
 * changes, and the new dataset is moved last. If the process dies in between,
 * the next build puts everything back (`recover`).
 */
export function publish(staged: { dataset: string; manifest?: string }, places: Places): void {
  const { dataset, manifest, staging, previous } = places;
  const saved = path.join(staging, "previous");
  fs.mkdirSync(saved);
  if (exists(manifest)) fs.copyFileSync(manifest, path.join(saved, "manifest.json"));
  fs.mkdirSync(path.dirname(dataset), { recursive: true });
  fs.mkdirSync(path.dirname(manifest), { recursive: true });
  fs.renameSync(saved, previous);

  let failure: unknown;
  try {
    if (exists(dataset)) fs.renameSync(dataset, path.join(previous, "dataset"));
    if (staged.manifest) fs.renameSync(staged.manifest, manifest);
    fs.renameSync(staged.dataset, dataset);
  } catch (error) {
    failure = error;
    putBack(places, `The replacement failed (${error})`);
  }
  try {
    dropPrevious(places);
  } catch (error) {
    console.warn(`[build-data] ${previous} is not needed any more, but could not be removed. The next build does it. ${error}`);
  }
  if (failure) throw failure;
}

/**
 * Repairs what a killed build left behind: if there is no dataset, dataset and
 * manifest go back to what they were before that build. Returns whether this
 * was necessary. Can be interrupted at any point and repeated. Throws before it
 * changes anything if it cannot tell what is there.
 */
export function recover(places: Places, files: readonly string[]): boolean {
  const { dataset, previous } = places;
  if (!exists(previous)) return false;
  const unfinished = !exists(dataset);
  if (unfinished) {
    putBack(places, "A build was killed");
  } else if (exists(path.join(previous, "dataset")) && !files.every((name) => exists(path.join(dataset, name)))) {
    // No build leaves this behind, so only a person can tell which one is right.
    throw new UnfinishedReplacement(
      `${dataset} is incomplete, and ${previous} holds the dataset from before a build that was killed. ` +
        "Delete the wrong one and start the build again."
    );
  }
  dropPrevious(places);
  return unfinished;
}

/** `previous` stays complete until the dataset is back, so this can be repeated. */
function putBack({ dataset, manifest, previous }: Places, reason: string): void {
  try {
    // Without permission to list or to enter the folder, this throws before anything changes.
    const kept = fs.readdirSync(previous).filter((name) => exists(path.join(previous, name)));
    const saved = path.join(previous, "manifest.json");
    if (!kept.includes("manifest.json")) {
      fs.rmSync(manifest, { force: true }); // there was none
    } else if (!exists(manifest) || !fs.readFileSync(manifest).equals(fs.readFileSync(saved))) {
      const copy = path.join(previous, "manifest.copy.json");
      fs.copyFileSync(saved, copy);
      fs.renameSync(copy, manifest);
    }
    if (kept.includes("dataset")) fs.renameSync(path.join(previous, "dataset"), dataset);
  } catch (error) {
    throw new UnfinishedReplacement(
      `${reason}, and putting the old files back failed (${error}). They are in ${previous}. The next build tries again.`
    );
  }
}

/** Moves `previous` away in one step: half deleted, it would look like something to put back. */
function dropPrevious({ staging, previous }: Places): void {
  fs.mkdirSync(staging, { recursive: true });
  fs.renameSync(previous, path.join(staging, randomUUID()));
}
