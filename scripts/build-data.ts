/**
 * Builds the dataset of a chronicle from its sources:
 *
 *   pnpm build:data                     build, compare with the manifest, replace
 *   pnpm build:data --update-manifest   the same, but accept the differences
 *
 * A build that fails or is killed cannot lose the dataset
 * (`data-publication.ts`). Where the sources come from is described in
 * `docs/data-sources.md`.
 */
import path from "node:path";
import { parseItems } from "./parse-items";
import { parseNpcs } from "./parse-npcs";
import { parseDrops } from "./parse-drops";
import { parseSpawns } from "./parse-spawns";
import { parseRecipes } from "./parse-recipes";
import { parseArmorSets } from "./parse-armorsets";
import { parseSkills } from "./parse-skills";
import { parseMultisells } from "./parse-multisell";
import { parseBuyLists } from "./parse-buylists";
import { parseClasses } from "./parse-classes";
import { parseQuests } from "./parse-quests";
import { parseQuestName } from "./parse-questname";
import { parseRegions } from "./parse-regions";
import { parseHuntingZones } from "./parse-huntingzones";
import { parseHennas } from "./parse-hennas";
import { getChronicleSources } from "./chronicle-sources";
import { buildDataset, manifestPath } from "./data-manifest";
import { UnfinishedReplacement } from "./data-publication";
import {
  isChronicle,
  SUPPORTED_CHRONICLES,
  type Chronicle,
} from "@l2api/core";

function parseArgs(): { chronicle: Chronicle; updateManifest: boolean } {
  let chronicle: Chronicle = "interlude";
  let updateManifest = false;
  for (const arg of process.argv.slice(2)) {
    const value = arg.startsWith("--chronicle=") ? arg.slice("--chronicle=".length) : null;
    if (arg === "--update-manifest") {
      updateManifest = true;
    } else if (value !== null && isChronicle(value)) {
      chronicle = value;
    } else {
      throw new Error(
        `Unknown argument: ${arg}. Use --chronicle=<${SUPPORTED_CHRONICLES.join("|")}> and --update-manifest.`
      );
    }
  }
  return { chronicle, updateManifest };
}

/** Runs all parsers. Later ones read what earlier ones wrote. */
async function generate(chronicle: Chronicle): Promise<void> {
  const start = Date.now();

  const items = await parseItems(chronicle);
  console.log();

  const npcs = await parseNpcs(chronicle);
  console.log();

  const drops = await parseDrops(chronicle);
  console.log();

  const spawns = await parseSpawns(chronicle);
  console.log();

  const recipes = await parseRecipes(chronicle);
  console.log();

  const armorSets = await parseArmorSets(chronicle);
  console.log();

  const skills = await parseSkills(chronicle);
  console.log();

  const multisells = await parseMultisells(chronicle);
  console.log();

  const buyLists = await parseBuyLists(chronicle);
  console.log();

  const classesResult = await parseClasses(chronicle);
  console.log();

  const quests = await parseQuests(chronicle);
  console.log();

  // questname.json is optional per chronicle. parseQuestName returns an
  // empty map when `questNameDatFile` isn't declared in chronicle-sources;
  // when it IS declared, it fails loud on missing/unreadable inputs.
  const questNameSources = getChronicleSources(chronicle);
  const questNames = questNameSources.questNameDatFile
    ? await parseQuestName(chronicle)
    : new Map();

  // regions.json follows the same configured-vs-skip pattern.
  console.log();
  const regions = questNameSources.mapRegionsXmlFile
    ? await parseRegions(chronicle)
    : null;

  // huntingzones.json: same pattern as questname/regions:
  // configured ⇒ required at build time, unconfigured ⇒ skip.
  console.log();
  const huntingZones = questNameSources.huntingZoneDatFile
    ? await parseHuntingZones(chronicle)
    : null;

  // hennas.json joins hennas.xml (mechanics) with hennagrp-e.dat
  // (display fields). XML drives canonical row set; DAT decorates.
  console.log();
  const hennas = questNameSources.hennasXmlFile
    ? await parseHennas(chronicle)
    : null;

  let totalCategories = 0;
  let totalDropEntries = 0;
  for (const npc of drops) {
    totalCategories += npc.categories.length;
    for (const cat of npc.categories) {
      totalDropEntries += cat.drops.length;
    }
  }
  const distinctSpawnNpcIds = new Set(spawns.map((s) => s.npcId)).size;

  const elapsed = ((Date.now() - start) / 1000).toFixed(1);

  console.log(`\n[build-data] Summary (chronicle=${chronicle})`);
  console.log(`  Items:                ${items.length}`);
  console.log(`  NPCs:                 ${npcs.length}`);
  console.log(`  NPCs with drops:      ${drops.length}`);
  console.log(`  Drop categories:      ${totalCategories}`);
  console.log(`  Drop entries:         ${totalDropEntries}`);
  console.log(`  Spawn rows:           ${spawns.length}`);
  console.log(`  Distinct spawn npcs:  ${distinctSpawnNpcIds}`);
  console.log(`  Recipes:              ${recipes.length}`);
  console.log(`  Armor sets:           ${armorSets.length}`);
  console.log(`  Skills:               ${skills.length}`);
  const totalMultisellEntries = multisells.reduce(
    (n, m) => n + m.entries.length,
    0
  );
  console.log(
    `  Multisells:           ${multisells.length} files, ${totalMultisellEntries} entries`
  );
  const totalBuyListProducts = buyLists.reduce(
    (n, b) => n + b.products.length,
    0
  );
  const distinctShopNpcs = new Set(buyLists.map((b) => b.npcId)).size;
  console.log(
    `  BuyLists:             ${buyLists.length} (${distinctShopNpcs} NPCs, ${totalBuyListProducts} products)`
  );
  const totalClassSkillRows = classesResult.classes.reduce(
    (n, c) => n + c.skills.length,
    0
  );
  console.log(
    `  Classes:              ${classesResult.classes.length} (${totalClassSkillRows} skill-learn rows)`
  );
  console.log(`  Spellbooks:           ${classesResult.spellbooks.length}`);
  const questsWithRewards = quests.filter(
    (q) =>
      q.rewards.items.length > 0 ||
      q.rewards.adena !== null ||
      q.rewards.exp !== null ||
      q.rewards.sp !== null
  ).length;
  console.log(
    `  Quests:               ${quests.length} (${questsWithRewards} with rewards)`
  );
  if (questNames.size > 0) {
    const javaQuestIds = new Set(quests.map((q) => q.id));
    let matchedDescriptions = 0;
    for (const id of questNames.keys()) {
      if (javaQuestIds.has(id as number)) matchedDescriptions++;
    }
    console.log(
      `  Quest descriptions:   ${matchedDescriptions}/${quests.length} (${questNames.size} DAT records, ${questNames.size - matchedDescriptions} client-only stubs ignored)`
    );
  }
  if (regions) {
    let mapped = 0;
    for (const c of regions.grid.cells) if (c >= 0) mapped++;
    console.log(
      `  Regions:              ${regions.regions.length} (${mapped}/${regions.grid.cells.length} grid cells mapped)`
    );
  }
  if (huntingZones) {
    console.log(
      `  Hunting locations:    ${huntingZones.length} (spatial; catch-alls dropped)`
    );
  }
  if (hennas) {
    const withDisplay = hennas.filter((h) => h.displayName != null).length;
    console.log(
      `  Hennas:               ${hennas.length} (${withDisplay} with DAT display, ${hennas.length - withDisplay} mechanics-only)`
    );
  }
  console.log(`  Completed in ${elapsed}s\n`);
}

/** At most this many differences are printed one by one. */
const MAX_LINES = 40;

async function main() {
  const { chronicle, updateManifest } = parseArgs();
  const repo = process.cwd();
  const manifest = path.relative(repo, manifestPath(repo, chronicle));
  console.log(`[build-data] Building chronicle: ${chronicle}\n`);

  const differences = await buildDataset({ chronicle, repo, updateManifest, generate: () => generate(chronicle) });

  if (differences.length === 0) {
    console.log(`[build-data] Every source and every result matches ${manifest}.`);
    return;
  }
  console.log(`[build-data] ${differences.length} difference(s) from ${manifest}:`);
  for (const line of differences.slice(0, MAX_LINES)) console.log(`  ${line}`);
  if (differences.length > MAX_LINES) console.log(`  … and ${differences.length - MAX_LINES} more`);
  if (updateManifest) {
    console.log("[build-data] Accepted: dataset and manifest are updated. Review them with `git diff` and `pnpm data:diff`.");
  } else {
    console.error("[build-data] Stopped, the dataset is unchanged. To accept the differences: `pnpm build:data --update-manifest`.");
    process.exitCode = 1;
  }
}

main().catch((err) => {
  const state = err instanceof UnfinishedReplacement ? "" : ", this build replaced nothing";
  console.error(`[build-data] Failed${state}:`, err);
  process.exitCode = 1;
});
