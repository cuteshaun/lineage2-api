import path from "node:path";
import type { Chronicle } from "./chronicles";

/**
 * Runtime data paths for a chronicle.
 *
 * These paths are statically scoped to `data/<...>`, which ships with the
 * API function; nothing here points outside the project.
 *
 * For build-only source XML paths (which escape the project root), use
 * `getChronicleSources()`.
 */
export interface ChronicleDataConfig {
  /** Absolute path to the manual fixes JSON for this chronicle */
  manualFixesPath: string;
  /** Absolute path to the directory where generated JSON is written/read */
  generatedDir: string;
}

// One explicit entry per chronicle: the `never` check below turns a missing
// one into a compile error.
function configFor(chronicle: Chronicle): ChronicleDataConfig {
  const root = process.cwd();
  switch (chronicle) {
    case "interlude":
      return {
        manualFixesPath: path.join(root, "data", "manual-fixes", "interlude.json"),
        generatedDir: path.join(root, "data", "generated", "interlude"),
      };
    default: {
      const _exhaustive: never = chronicle;
      throw new Error(`Unknown chronicle: ${_exhaustive}`);
    }
  }
}

/**
 * Tools that run outside the repository root (the Hono dev server, the
 * static builds of the landing and the explorer) set `L2API_ROOT` to the
 * repository root. The data build sets it to a staging copy
 * (`scripts/data-manifest.ts`). Without it, paths resolve from
 * `process.cwd()`. Production relies on that: the function runs in its own
 * folder, and `scripts/build-site.mjs` copies `data/generated` into it.
 */
export function getChronicleDataConfig(
  chronicle: Chronicle
): ChronicleDataConfig {
  const root = process.env.L2API_ROOT;
  if (root) {
    return {
      manualFixesPath: path.join(root, "data", "manual-fixes", `${chronicle}.json`),
      generatedDir: path.join(root, "data", "generated", chronicle),
    };
  }
  return configFor(chronicle);
}
