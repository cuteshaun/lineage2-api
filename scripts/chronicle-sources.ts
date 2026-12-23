import path from "node:path";
import type { Chronicle } from "@l2api/core";

/**
 * Build-only source paths for a chronicle.
 *
 * The datapack lies outside the repository. The paths are intentionally
 * separated from `chronicle-config.ts` so that runtime code (route handlers,
 * loaders) never imports them: the datapack is not deployed.
 *
 * Parsers take every path from here. The source manifest records all files
 * below these paths (`data-manifest.ts`), so a path that a parser builds
 * itself would be an input that nobody checks.
 */
export interface ChronicleSources {
  itemsXmlDir: string;
  npcsXmlDir: string;
  /** Absolute path to `spawnlist.sql` in the upstream datapack. */
  spawnlistSqlFile: string;
  /** Absolute path to `raidboss_spawnlist.sql` in the upstream datapack. */
  raidbossSpawnlistSqlFile: string;
  /** Absolute path to `grandboss_data.sql` in the upstream datapack. */
  grandbossDataSqlFile: string;
  /**
   * Absolute paths to the three encrypted L2 client `*grp.dat` tables
   * (etcitem / weapon / armor). Source of truth for itemId → iconName.
   */
  clientGrpFiles: {
    etcitem: string;
    weapon: string;
    armor: string;
  };
  /**
   * Absolute path to the directory holding exported icon PNGs that the
   * public site serves under `/icons/`. Used at build time to resolve a
   * `iconName` to a concrete file that actually exists on disk.
   */
  iconsDir: string;
  /** Absolute path to `recipes.xml` in the upstream datapack. */
  recipesXmlFile: string;
  /** Absolute path to `armorSets.xml` in the upstream datapack. */
  armorSetsXmlFile: string;
  /** Absolute path to the `skills/` XML directory in the upstream datapack. */
  skillsXmlDir: string;
  /** Absolute path to `skillname-e.dat` (encrypted L2 client table): skill descriptions. */
  skillNameDatFile: string;
  /** Absolute path to the `multisell/` XML directory in the upstream datapack. */
  multisellXmlDir: string;
  /** Absolute path to the `classes/` XML directory in the upstream datapack. */
  classesXmlDir: string;
  /** Absolute path to `spellbooks.xml` in the upstream datapack. */
  spellbooksXmlFile: string;
  /** Absolute path to the `ClassId.java` enum (canonical class tree: id, name, race, type, level, parent). */
  classIdEnumFile: string;
  /** Absolute path to `buyLists.xml` in the upstream datapack. */
  buyListsXmlFile: string;
  /** Absolute path to the `scripting/quests/` directory (Java quest scripts). */
  questsScriptsDir: string;
  /**
   * Absolute path to `questname-e.dat` (encrypted L2 client quest table).
   * **Optional**: chronicles that don't ship a questname DAT omit this
   * field entirely. When set, `parse-questname.ts` runs and the file
   * is required — missing/unreadable/undecodable fails the build loud.
   */
  questNameDatFile?: string;
  /**
   * Absolute path to `mapRegions.xml` in the upstream datapack — the
   * 19-region named table plus sparse (geoX, geoY) tile grid that
   * powers M4 region resolution.
   * **Optional**: chronicles that don't ship a regions XML omit this
   * field. When set, `parse-regions.ts` runs and the file is required
   * — missing/unreadable fails the build loud.
   */
  mapRegionsXmlFile?: string;
  /**
   * Absolute path to `huntingzone-e.dat` — the encrypted L2 client
   * table of player-facing area names with center anchors (e.g.
   * "Cruma Tower", "Sea of Spores", "Ant Nest"). Powers M7 location
   * resolution as a finer-grained complement to `primaryRegion`.
   * **Optional**: chronicles that don't ship a hunting-zone DAT
   * omit this field. When set, `parse-huntingzones.ts` runs and the
   * file is required — missing/unreadable/undecodable fails the
   * build loud.
   */
  huntingZoneDatFile?: string;
  /**
   * Absolute path to `hennas.xml` — the upstream mechanical table
   * for henna symbols (`symbolId`, `dyeId`, `price`, stat deltas,
   * allowed class ids).
   * **Optional**: chronicles that don't ship a hennas XML omit this
   * field. When set, `parse-hennas.ts` runs and the file is required.
   */
  hennasXmlFile?: string;
  /**
   * Absolute path to `hennagrp-e.dat` — the encrypted L2 client
   * table of henna display fields (display name, icon slug, short
   * stat label). Joined to `hennas.xml` by `dyeItemId`.
   * **Optional**: chronicles that don't ship a hennagrp DAT omit
   * this field. When set, `parse-hennas.ts` reads what it can; any
   * symbols whose display fields fail to decode are emitted with
   * nullable display fields rather than failing the build.
   */
  hennaGrpDatFile?: string;
}

interface Datapack {
  /** What the datapack is and where it came from; copied into the manifest. */
  source: string;
  /** Environment variable with the folder of the local copy. */
  envVar: string;
  /** Folder used without the variable, relative to the repository root. */
  defaultDir: string;
}

const DATAPACKS: Record<Chronicle, Datapack> = {
  interlude: {
    source:
      "aCis 382, Interlude/L2J_aCis/aCis_382_LATEST_STABLE from https://svn.code.sf.net/p/l2jopensource/projects, r1 of 2020-04-11",
    envVar: "L2API_DATAPACK_INTERLUDE",
    defaultDir: "../aCis_382_LATEST_STABLE",
  },
};

export function getDatapack(chronicle: Chronicle, repo = process.cwd()): Datapack & { dir: string } {
  const datapack = DATAPACKS[chronicle];
  return { ...datapack, dir: path.resolve(repo, process.env[datapack.envVar] || datapack.defaultDir) };
}

/** `datapack` contains `aCis_datapack` and `aCis_gameserver`. */
function interludeSources(repo: string, datapack: string): ChronicleSources {
  const xml = path.join(datapack, "aCis_datapack/data/xml");
  const sql = path.join(datapack, "aCis_datapack/sql");
  const java = path.join(datapack, "aCis_gameserver/java/net/sf/l2j/gameserver");
  const client = path.join(repo, "data/datapack/interlude");
  return {
    itemsXmlDir: path.join(xml, "items"),
    npcsXmlDir: path.join(xml, "npcs"),
    spawnlistSqlFile: path.join(sql, "spawnlist.sql"),
    raidbossSpawnlistSqlFile: path.join(sql, "raidboss_spawnlist.sql"),
    grandbossDataSqlFile: path.join(sql, "grandboss_data.sql"),
    clientGrpFiles: {
      etcitem: path.join(client, "etcitemgrp.dat"),
      weapon: path.join(client, "weapongrp.dat"),
      armor: path.join(client, "armorgrp.dat"),
    },
    iconsDir: path.join(repo, "public/icons"),
    recipesXmlFile: path.join(xml, "recipes.xml"),
    armorSetsXmlFile: path.join(xml, "armorSets.xml"),
    skillsXmlDir: path.join(xml, "skills"),
    skillNameDatFile: path.join(client, "skillname-e.dat"),
    multisellXmlDir: path.join(xml, "multisell"),
    classesXmlDir: path.join(xml, "classes"),
    spellbooksXmlFile: path.join(xml, "spellbooks.xml"),
    classIdEnumFile: path.join(java, "enums/actors/ClassId.java"),
    buyListsXmlFile: path.join(xml, "buyLists.xml"),
    questsScriptsDir: path.join(java, "scripting/quests"),
    questNameDatFile: path.join(client, "questname-e.dat"),
    mapRegionsXmlFile: path.join(xml, "mapRegions.xml"),
    huntingZoneDatFile: path.join(client, "huntingzone-e.dat"),
    hennasXmlFile: path.join(xml, "hennas.xml"),
    hennaGrpDatFile: path.join(client, "hennagrp-e.dat"),
  };
}

export function getChronicleSources(chronicle: Chronicle, repo = process.cwd()): ChronicleSources {
  const { dir } = getDatapack(chronicle, repo);
  switch (chronicle) {
    case "interlude":
      return interludeSources(repo, dir);
    default: {
      const _exhaustive: never = chronicle;
      throw new Error(`Unknown chronicle: ${_exhaustive}`);
    }
  }
}
