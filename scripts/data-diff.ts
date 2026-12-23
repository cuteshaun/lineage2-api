/**
 * What a change means for users of the API:
 *
 *   pnpm data:diff record before.gz                      this checkout
 *   pnpm data:diff record before.gz --root ../other      another one
 *   pnpm data:diff compare before.gz after.gz
 *
 * `compare` exits with 0 if the recordings are the same, 1 if they differ and
 * 2 on an error. Recordings are not committed.
 */
import path from "node:path";
import { compareRecordings, formatReport } from "./audit/response-diff";
import { openCheckout, readRecording, writeRecording } from "./audit/response-recording";

const USAGE = "Usage: pnpm data:diff record <file> [--root <checkout>] | compare <before> <after>";

async function main(command: string, ...args: string[]) {
  if (command === "record" && (args.length === 1 || (args.length === 3 && args[1] === "--root"))) {
    const [file, , root = "."] = args;
    await writeRecording(await openCheckout(path.resolve(root)), file);
    console.log(`${file}: ${readRecording(file).responses.size} requests recorded, long lists with all their pages`);
  } else if (command === "compare" && args.length === 2) {
    const [before, after] = args.map(readRecording);
    const changes = compareRecordings(before, after);
    console.log(formatReport(before, after, changes));
    process.exitCode = changes.size === 0 ? 0 : 1;
  } else {
    throw new Error(USAGE);
  }
}

const [command = "", ...args] = process.argv.slice(2);
main(command, ...args).catch((error) => {
  console.error(error);
  process.exitCode = 2;
});
