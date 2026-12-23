/**
 * A build that kills its own process between the two renames of a replacement,
 * at the first moment without a dataset:
 *
 *   node --import tsx tests/fixtures/killed-build.ts <repository>
 */
import fs from "node:fs";
import path from "node:path";
import { getChronicleDataConfig } from "@l2api/core";
import { buildDataset, DATASET_FILES } from "../../scripts/data-manifest";

const repo = process.argv[2];
const rename = fs.renameSync;
fs.renameSync = (from, to) => {
  rename(from, to);
  if (!fs.existsSync(path.join(repo, "data/generated/interlude"))) process.kill(process.pid, "SIGKILL");
};

async function generate() {
  const { generatedDir } = getChronicleDataConfig("interlude");
  fs.mkdirSync(generatedDir, { recursive: true });
  for (const name of DATASET_FILES.interlude) fs.writeFileSync(path.join(generatedDir, name), "[2]");
}

void buildDataset({ chronicle: "interlude", repo, generate, updateManifest: true });
