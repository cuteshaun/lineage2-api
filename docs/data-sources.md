# Data sources, provenance and licensing

Where the data comes from, which exact version, how to rebuild and check it, and what is known about the right to use it. Recorded on 2026-12-22.

## Interlude sources

| Source | Provides | Parser | Output |
|---|---|---|---|
| Datapack XML: `items/`, `npcs/`, `skills/`, `classes/`, `multisell/`, `recipes.xml`, `armorSets.xml`, `spellbooks.xml`, `buyLists.xml`, `mapRegions.xml`, `hennas.xml` | Items, NPCs, drops, skills, classes, exchanges, recipes, sets, spellbooks, shops, regions, hennas | `scripts/parse-*.ts` | one JSON file each in `data/generated/interlude` |
| Datapack SQL: `spawnlist.sql`, `raidboss_spawnlist.sql`, `grandboss_data.sql` | Spawn points | `parse-spawns.ts` | `spawns.json` |
| Server Java: `scripting/quests/*.java`, `ClassId.java` | Quests, class tree | `parse-quests.ts`, `parse-classes.ts` | `quests.json`, `classes.json` |
| Game client files (DAT) | Icon names, skill text, quest text, hunting zones, henna names | `parse-icon-mappings.ts`, `parse-skills.ts`, `parse-questname.ts`, `parse-huntingzones.ts`, `parse-hennas.ts` | merged into the files above, plus `questname.json` and `huntingzones.json` |
| Icon images, `public/icons` | 4,002 PNG files | – | served as they are |

Rules the build applies on top are in [`data-normalizations.md`](./data-normalizations.md).

### Every source row is accounted for

| Data | In the source | Published in `/raw` or the dataset | Difference |
|---|---:|---:|---|
| Items | 9,208 | 9,206 | 749 and 980 are placeholders named "0" |
| NPCs | 6,473 | 6,472 | 32110 has no name |
| Drop rows | 29,531 | 29,531 | |
| Skills | 2,651 | 2,651 | 15,308 levels |
| Recipes, armor sets, hennas, spellbooks | 871, 51, 180, 334 | the same | |
| Buy lists | 675 | 463 | 212 are administrator lists (NPC id −1) |
| Spawn rows | 40,879 | 40,878 | Frintezza at (0,0,0) |
| Quest scripts | 329 | 329 | one shared helper class is not a quest |
| Exchange files | 85 | 11 | the allow-list |

The table counts raw records. A public list can be shorter, because copies of an NPC are merged and special ability versions are shown on their base weapon ([rules](./data-normalizations.md)).

**Numbers on the site.** The landing and the explorer's overview show the totals of the public lists. "Drops & Spoil" is the only raw count, the number of drop rows, because no list of the API has all drops. The pages read the numbers when they are built. `pnpm build:site` then compares each one with the API or the dataset and fails if it is wrong.

## Datapack: aCis 382

| | |
|---|---|
| Project | aCis, an Interlude server emulator, folder `aCis_382_LATEST_STABLE` |
| Where the copy came from | Subversion, `https://svn.code.sf.net/p/l2jopensource/projects`, path `Interlude/L2J_aCis/aCis_382_LATEST_STABLE` |
| Revision | r1, 2020-04-11 21:50:31 UTC, repository id `86595f6d-a42f-4182-a865-548ef68c1f44` |
| Checked | All 576 files below the source paths match the checksums Subversion recorded |
| Not confirmed | That repository is a third-party collection. Nothing shows that it equals an official aCis release |

The maintainer keeps a local copy. It is not in this repository and does not need to be downloaded again. The variable `L2API_DATAPACK_INTERLUDE` names its folder, the one that contains `aCis_datapack` and `aCis_gameserver`. Without it, the build looks for `../aCis_382_LATEST_STABLE`, next to the repository.

## Rebuild and check

| Command | What it does |
|---|---|
| `pnpm build:data` | Compares every source with the manifest, builds in `data/.build`, compares the results, then replaces the dataset as a whole. A difference or an error stops it, and the dataset stays as it was |
| `pnpm build:data --update-manifest` | The same, but accepts the differences: it prints them and writes the new manifest. There is no other way to change it |
| `pnpm verify:data` | Compares everything that is in the repository with the manifest. Needs no datapack; CI runs it |
| `pnpm data:diff` | Shows what changes for users of the API, see [below](#the-response-diff) |

After a change to a parser, an override or a source:

```bash
export L2API_DATAPACK_INTERLUDE=/path/to/aCis_382_LATEST_STABLE
pnpm data:diff record /tmp/before.gz       # before the change
pnpm build:data --update-manifest          # after it
pnpm data:diff record /tmp/after.gz
pnpm data:diff compare /tmp/before.gz /tmp/after.gz
```

Only one build runs at a time; a second one stops at once. A result with missing or additional files is refused, also with `--update-manifest`: the list of files is `DATASET_FILES` in `scripts/data-manifest.ts`. `build:data` and `verify:data` also refuse links and other special files, in the dataset and in the sources: no checksum covers what a link leads to.

**If a build fails or is killed.** Everything new is written to `data/.build` first, and the old dataset and manifest are kept there until the new dataset is in place.

- If the replacement fails, both are put back at once, and the error is reported. If that fails too, the error says where the old files are, and the next build tries again.
- If the process is killed during the replacement, the dataset folder can be missing. The next `pnpm build:data` puts both back before it does anything else, even without the datapack. Until then `pnpm verify:data` fails and says so.
- A dataset, manifest or backup that cannot be examined, for example without permission, never counts as missing. The build stops, names the path and changes nothing. Once it has access again, the next build works as described above.
- A power cut can also damage files that had not reached the disk. `pnpm verify:data` finds that, and `git checkout -- data` or a new build repairs it.

The code change, the dataset and the manifest belong in one commit. In a pull request, CI makes the same comparison with the target branch and puts it into the job summary.

### The manifest

`data/sources/interlude.json` ties the dataset to what it was built from. It has no dates and no local paths, so the same build writes the same file.

| Part | Content |
|---|---|
| `source` | Name, origin and revision of the datapack, from `scripts/chronicle-sources.ts` |
| `datapack` | SHA-256 of all 576 files below the source paths, also of the exchange files that no parser reads |
| `repository` | SHA-256 of the seven client files and of the manual overrides |
| `icons` | Number of icons, and one digest over their names and contents. It tells that an icon changed, not which one; Git does |
| `parsers` | SHA-256 of the parser code, and the version of the library that reads the XML |
| `dataset` | SHA-256 of the 16 generated files |
| `toolchain` | Node.js, pnpm and tsx of the accepted build. For information only: other versions are fine if the results match |

Even a comment in a parser changes its checksum and asks for a rebuild. That is intended: the dataset always belongs to exactly the committed code.

CI has no datapack, so it cannot notice a dataset file and its checksum in the manifest that were edited together. A rebuild does.

The digest of the icons can be repeated without the script, in `public/icons`:

```bash
export LC_ALL=C
ls *.png | tr '\n' '\0' | xargs -0 shasum -a 256 | shasum -a 256
```

### The response diff

`record` asks the API of a checkout in-process, without a server; `--root` names another checkout. A recording holds the complete answers (status, headers and body) to about 93,000 requests: every route for every id, hidden and merged ones included, and a fixed list of typical queries (sorting, filters, search, paging, errors). A list that is longer than its default answer is also recorded page by page. It does not try every combination of parameters.

`compare` matches rows by what they are about, not by position, and groups the differences by route and field, with examples. A changed order, `null` instead of a missing field, another status and another header are differences too.

For a long list the report has two more groups. `pages` is about each page: its status, headers, paging fields and number of rows. `all rows` compares the rows of all pages as one list, because one new row moves all others.

### Contributing without the datapack

The datapack is not in this repository, so many contributors cannot rebuild the dataset. They can still change a parser or an override: the maintainer does the rebuild.

**Contributor**

1. Change the parser or the override. Add a test, and update [`data-normalizations.md`](./data-normalizations.md) if a rule changes. Leave `data/generated` and `data/sources` as they are.
2. Write into the pull request which values are wrong today and what they should be.
3. One CI step then fails, the last one: `Dataset matches its source manifest`. That is expected, because the dataset does not belong to the new code yet. Every other step should pass, and the response diff is still empty.

**Maintainer**

1. Read the whole change first: a build runs the code of the pull request on your machine.
2. Record `main`, check out the pull request, rebuild with `--update-manifest`, record again and compare, with the commands [above](#rebuild-and-check). Every difference has to be one that the pull request announces.
3. Commit the dataset, the manifest and the snapshots that hold changed values to the branch of the pull request. Then all of CI passes, and the job summary shows what changes for users of the API.

This is only about what the manifest covers: parsers (`scripts/parse-*.ts`, `scripts/lib`), overrides, client files, icons, and the version of `fast-xml-parser`.

## Client files

Sixteen files of an Interlude client are committed in `data/datapack/interlude`. The build reads seven; their checksums are in the manifest.

| Files | Used for |
|---|---|
| `armorgrp.dat`, `etcitemgrp.dat`, `weapongrp.dat` | Icons |
| `skillname-e.dat` | Skill text |
| `questname-e.dat` | Quest text |
| `huntingzone-e.dat` | Locations |
| `hennagrp-e.dat` | Henna names |
| `itemname-e.dat` | Not read by the build; used by one audit script |
| `classinfo-e.dat`, `npcgrp.dat`, `npcname-e.dat`, `raiddata-e.dat`, `recipe-c.dat`, `skillgrp.dat`, `symbolname-e.dat`, `zonename-e.dat` | Nothing |

### Policy (approved 2026-12-22)

1. No new client files are committed, for any chronicle.
2. The existing files and icons stay. Nothing is removed, and the Git history is not rewritten, without the owner's explicit approval.
3. For new chronicles, client files stay on the maintainer's machine. The manifest records their checksums, and only the extracted fields reach the dataset.
4. Decoded dumps of client files are never committed (`.gitignore` covers them).

## Licensing

The MIT licence of this repository covers its code. It cannot grant rights to material the project does not own. This is what is known, not legal advice:

| Material | In this repository | Known licence | Concern |
|---|---|---|---|
| Project code | yes | MIT | – |
| aCis datapack and server | no; facts derived from it | None found in the copy: no licence file, and no licence text in the files the build reads | The terms for derived data are unknown |
| Client data files (16 DAT) | yes | None recorded | Game client material of its publisher; no permission to redistribute is on record |
| Client text in the dataset (skill descriptions, quest text, zone and henna names) | yes, and on the public site | None recorded | The same |
| Icons (4,002 PNG) | yes, and on the public site | None recorded | The same |

What follows from that:

- The repository is public, so all of this is already distributed. Committing nothing new limits the concern but does not settle it.
- Nine of the sixteen client files are not needed for a build. If the owner decides to reduce the exposure, these can go first without changing any output. The other seven could move to the maintainer's machine, because the manifest holds their checksums.
- Deleting files from the current branch does not remove them from the Git history.

**To settle first (approved 2026-12-22).** Licensing and redistribution are addressed before:

- a dataset of a new chronicle is published (task 4.2),
- anything commercial starts (8.3),
- bulk downloads (7.2) or embeddable tooltips with icons (7.3), because they spread the same material further.

## Planned sources for other chronicles

Pinned candidates. Nothing from them is in this repository. Each one gets a manifest like the Interlude one before any of its data is published.

| Chronicle | Main source | Cross-check | Licence | Main risk |
|---|---|---|---|---|
| High Five | [L2J datapack `b319c9a4`](https://gitlab.com/l2j/l2j-server-datapack/-/commit/b319c9a4a0a2ce53808306b113e3ee6c834a7f94) with [game `abf641b8`](https://gitlab.com/l2j/l2j-server-game/-/commit/abf641b8fbaae8d639fb8364b0deccc3f9bebdf7) | [L2J Mobius `6009430d`](https://gitlab.com/MobiusDevelopment/L2J_Mobius/-/tree/6009430d8162e61e6e30eb2263b0841c992b4fcd) | GPLv3 | Different drop model and units |
| C4 | L2J Mobius C4 XML, if it proves to be real C4 data; otherwise [L2JLisvus `fdc7e33a`](https://gitlab.com/TheDnR/l2j-lisvus/-/commit/fdc7e33af5d69067b41a6ee7cc7c07fe7aa35975) (SQL and CSV) | The other of the two | Mobius: GPLv3 and MIT, per file. Lisvus: GPLv3 | Whether the Mobius data is genuine C4 is unverified |
| Gracia Final | [L2J `f7d46bdc`](https://gitlab.com/l2j/l2j-server-datapack/-/blob/f7d46bdc5e0eec7ded95cbf9bbd6d790c3d03db6/README.md) with [game `2a18d51a`](https://gitlab.com/l2j/l2j-server-game/-/commit/2a18d51a10ffdc83e964f023a5353a637f43aeed) (SQL and XML) | None that is independent | GPLv3 or later | Weak validation; some quests are unfinished in the source |

What the GPL means for a dataset derived from these packs is part of the [licensing questions](#licensing) to settle before High Five is published.

Fan-made databases are used only to compare single values by hand, never as a source.
