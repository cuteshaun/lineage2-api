/**
 * Checks that the committed dataset is what the committed code and sources
 * produce, as far as that is possible without the datapack:
 *
 *   pnpm verify:data
 *
 * Runs in CI. It finds edited, missing and extra dataset files, changed client
 * files and overrides, and parsers that changed without a rebuild. The icons
 * share one checksum: it tells that one changed, not which.
 */
import { SUPPORTED_CHRONICLES } from "@l2api/core";
import { verifyDataset } from "./data-manifest";

for (const chronicle of SUPPORTED_CHRONICLES) {
  const differences = verifyDataset(chronicle, process.cwd());
  if (differences.length === 0) {
    console.log(`[verify-data] ${chronicle}: matches data/sources/${chronicle}.json`);
    continue;
  }
  console.error(`[verify-data] ${chronicle}: ${differences.length} difference(s) from data/sources/${chronicle}.json`);
  for (const line of differences) console.error(`  ${line}`);
  console.error(
    "Dataset files are never edited by hand. After a change to a parser or a source, run `pnpm build:data --update-manifest`, " +
      "or leave this to the maintainer if you have no datapack (docs/data-sources.md)."
  );
  process.exitCode = 1;
}
