# Phase 1 plan: correct Interlude data

Status: **approved 2026-12-22.** Tasks 1.7 and 1.6 are done and merged. Tasks 1.1, 1.2 and 1.5 are done. The independent review approved them on 2026-12-24, and its minor findings are fixed. The [check on a preview](./deployment.md#check-on-a-preview) is open. No other task may start until the maintainer says so.

Every wrong value found in the [audit](./data-normalizations.md#errors) gets fixed, and the tools that make a data change reviewable come first. The reasons behind the choices are in [`decisions.md`](./decisions.md), the backlog with all other phases in [`roadmap.md`](./roadmap.md).

## Scope

**In:** wrong or misleading Interlude values, the contract corrections they need, a reproducible data build, two small platform errors, a pinned toolchain, documentation drift.

**Out:** new endpoints, filters and search (phase 2), recipes and skills (phase 3), any public High Five data, a framework for several chronicles, changes to hosting or framework, performance work, removal of client files, visual design.

If a task shows that something outside this scope is wrong, it gets a row in the backlog, not an extra commit.

## Order

| Step | Task | Needs |
|---|---|---|
| 1 | [1.7](#17-pinned-toolchain-corrected-documentation) Toolchain, documentation | – |
| 2 | [1.6](#16-reproducible-data-pipeline) Reproducible data pipeline | 1.7 |
| | **Stop for an independent review of 1.7 and 1.6** | |
| 3 | [1.1](#11-json-error-for-unexpected-failures) JSON error | – |
| 3 | [1.2](#12-no-long-caching-of-missing-files) Caching of missing files | – |
| 3 | [1.5](#15-landing-and-overview-counts-taken-from-the-data) Counts from the data | – |
| | **Stop for an independent review of 1.1, 1.2 and 1.5** | |
| 4 | [1.12](#112-special-abilities-on-the-right-weapon) Special abilities, with its own focused review | 1.6 |
| 4 | [1.14](#114-no-placeholder-text-on-npc-skills) Placeholder text | 1.6 |
| 4 | [1.4](#14-apella-exchange-real-price-clan-reputation-by-name) Apella exchange | 1.6 |
| 5 | [1.13](#113-npc-identity-shops-and-quests-of-merged-npcs) NPC identity | 1.6 |
| 5 | [1.3](#13-correct-rollcount) `rollCount` | 1.6 |
| 6 | [4.0](#40-private-look-at-high-five-data) Look at High Five data | – |
| 7 | [1.10](#110-drops-of-merged-monster-variants) Drops of variants | 1.3, 1.13, 4.0 |
| 7 | [1.8](#18-quest-repeatability-levels-and-start-npcs-from-the-client) Quest facts from the client | 1.6 |
| 7 | [1.9](#19-quest-rewards-with-several-outcomes) Quest rewards | 1.6, 4.0 |
| 8 | [1.11](#111-release-v100) v1.0.0 | the [gate](./roadmap.md#v100-gate) |

- 1.6 comes before every data change, because each one is reviewed with its response diff.
- 1.13 comes before 1.10: who an NPC is decides which records share a drop table.
- 1.9 and 1.10 get their final fields only after 4.0. Until then the [contract drafts](#contract-drafts) are drafts.
- 1.8 does not need 4.0 and can move up.

## Rules for every task

1. One task is one reviewable unit: its own commits, no other task mixed in. The maintainer pushes.
2. Every CI check passes: type checks, lint, tests, the OpenAPI drift check, the site build.
3. A task that changes published values puts the response diff (from 1.6) into the pull request. Every changed field must be expected; anything else is a bug.
4. Values and fields that a task does not name stay as they are, above all the rules marked **Intentional** in the audit.
5. A response change updates `docs/api-contract.md`, the schemas, `docs/openapi.json` and the snapshots together, and the explorer and docs pages that show the field.
6. A changed or new data rule updates its entry in [`data-normalizations.md`](./data-normalizations.md).
7. `data/generated` changes only through the parsers. `/raw` responses do not change in this phase.

## Tasks

### 1.7 Pinned toolchain, corrected documentation

**Problem.** No tool version is declared, and the environments differ:

| Where | pnpm | Node.js |
|---|---|---|
| CI | 10 | 22 |
| Production | chosen by Vercel | 24 |
| The maintainer's machine | 12.30.1 is found first; 10.11.0 is also installed | 26.15.1 is found first; 22.16.0 is also installed |
| `package.json` | not declared | not declared; types for Node 20 |

This had a side effect on 2026-12-22: running a script with pnpm 12 in CI mode deleted `node_modules` and installed it again. The result was inspected:

- No tracked file changed, and the installed versions match `pnpm-lock.yaml`.
- The folder now has pnpm 12's layout and store. pnpm 10 will want to rebuild it once.
- pnpm 12 did not apply the `ignoredBuiltDependencies` setting in `pnpm-workspace.yaml`. It skipped the install scripts of `esbuild` and `sharp` by its own rule; both work without them.
- Type checks, lint and all 151 tests pass. A full site build in a separate copy gives the same files as the build of 9 December, except for style class names in the docs that depend on the folder's path.

The task ends this state with one `pnpm install --frozen-lockfile` of the pinned version.

**Change**
- One declared version of pnpm (10) and of Node.js (24, as in production), used by local development, CI and Vercel. The defaults outside the repository stay as they are, and no other package is upgraded.
- README: the development URL `/api/interlude` answers 404, so use one that works; name the datapack variable.
- `docs/api.md` and `docs/api-contract.md`: "one record per unique name" is wrong (name and level), and paths starting with `src/lib/` no longer exist. `docs/api.md` sends readers to the README for adding a chronicle; the text is in the [roadmap](./roadmap.md#checklist-for-a-new-chronicle).
- Contract: `respawnRandom` is a range in both directions, and unknown query parameters are ignored and may get a meaning later.
- `docs/migration/phase-7.md` still says "not pushed".
- Outdated comments in `cleaned-npcs.ts`, `chronicle-config.ts`, `build-data.ts`, `Pagination.tsx`, `dto/class.ts`, `types.ts`, and the 9 lint warnings.

**Tests.** None new.

**Done when.** `pnpm --version` inside the repository prints the pinned version even if another pnpm comes first, CI is green on Node 24, and lint has no warnings.

**Not included.** Upgrades of other packages, changes to globally installed tools.

**Result.** Done on 2026-12-22.
- `package.json` names `pnpm@10.34.10` and Node.js `24.x`, and CI reads both there. Vercel takes only the major versions from it, for the build and for the API function; pnpm then switches to the exact release by itself ([details](./deployment.md#which-pnpm-a-deployment-uses)).
- `node_modules` was installed again with the pinned pnpm. `pnpm-lock.yaml` did not change.
- `pnpm lint` has no warnings and now fails on new ones.
- Checked after the merge on 2026-12-23: CI runs on Node.js 24, and production has no differences from `tests/contract/production.json` and still redirects the old addresses. Open: the versions in a Vercel build log and the runtime of the function.

### 1.6 Reproducible data pipeline

**Problem.** `pnpm build:data` works only if the datapack lies in one exact folder next to the repository. Nothing checks which version was read. Each parser writes its own file, so a failure in the middle leaves a mix of old and new files. A reviewer sees changed JSON, but not what changes for API users.

**Change**
- **Manifest** `data/sources/interlude.json`: source and revision; a checksum of every input the build reads (datapack, client files, icons, manual overrides); a checksum of the parser code; the versions of Node.js, pnpm and the packages used; a checksum of each of the 16 generated files.
- **Datapack folder** from `L2API_DATAPACK_INTERLUDE`. The present place stays the default. If the folder is missing, the error names the variable.
- **`pnpm build:data`** checks the inputs, builds into a staging folder, compares the result with the manifest, and only then replaces the dataset as a whole. Any difference stops it and leaves the dataset untouched.
- **`pnpm build:data --update-manifest`** is the only way to accept a difference. It prints what changed.
- **`pnpm verify:data`** compares everything that is in the repository with the manifest. It needs no datapack, so CI runs it.
- **`pnpm data:diff`** records the public responses of a checkout without a server and compares two recordings: which entities changed, in which endpoint and field, with examples. It covers every public entity, every endpoint and a fixed list of typical queries, not every combination of parameters. Recordings are not committed.

**Files.** `scripts/build-data.ts`, `scripts/chronicle-sources.ts`, new scripts for the manifest and the diff, `data/sources/interlude.json`, `package.json`, `ci.yml`, tests, README, AGENTS.md, [`data-sources.md`](./data-sources.md).

**Tests.** A changed, missing or extra file is found and named. A failing build leaves the dataset as it was. The manifest changes only with the flag. The diff of two equal recordings is empty; changed fields, moved rows and vanished entities are reported. Every route of the API is part of a recording.

**Done when**
- A rebuild from the maintainer's aCis copy gives the 16 committed files byte for byte, twice in a row from an empty folder.
- One changed byte in an input stops the build. A hand-edited dataset file fails CI.
- The diff between the code before and after this task is empty.

**Not included.** Other chronicles, a general extraction framework, moving or deleting client files.

**Result.** Done on 2026-12-22.
- Two builds in a fresh clone, each from an empty folder, gave the 16 committed files byte for byte.
- A changed, missing or extra source file and a failing parser left the dataset as it was. `pnpm verify:data` named every edited dataset file, client file, override and parser. The icons share one checksum: it tells that an icon changed, not which one.
- The response diff between `main` and this branch is empty, with 93,349 answers on each side.
- Parsers no longer run on their own; `pnpm build:data` runs all of them. `skillname-e.dat` is now required: without it, skill texts disappeared with only a warning.
- Both new CI checks ran for the first time in pull request 8 and passed.

**Review.** The independent review of 2026-12-22 found three blockers and four smaller points. All are fixed. What was wrong in the code has tests that fail without the fix.
- **Two builds at the same time** could publish an incomplete dataset, and `--update-manifest` accepted it. Now a second build stops at once, and an incomplete dataset is always refused.
- **A build killed during the replacement**, or a replacement that failed, could lose the previous dataset or leave a new one beside the old manifest. Now both are kept until the replacement is complete. A failure puts them back at once. After a kill the dataset folder can be missing until the next build puts it back ([details](./data-sources.md#rebuild-and-check)).
- **The response diff** missed changes in the default answer of long lists, and in status, headers and paging fields of their further pages: 159 lists were affected. Now every answer is recorded as it was given.
- **Smaller points.** Links and other special files are refused instead of ignored. A changed order of rows about the same thing is described correctly. The deployment record promised an exact pnpm release, and the results above claimed too much about killed builds and icons.
- **Found by the re-review:** without permission for a folder, the build took a dataset, manifest or backup for missing. A repair could then delete all three, or put the old manifest beside the new dataset. Now only what is certainly missing counts as missing; after any other answer of the file system the build stops and changes nothing.

### 1.1 JSON error for unexpected failures

**Problem.** If a handler throws, the client gets a plain-text 500 without CORS headers and without `no-store`. The contract promises JSON errors that are never cached.

**Change.** An `onError` handler in `createApp` that returns `jsonError("Internal server error", 500)` and writes the cause to the function log only.

**Files.** `apps/api/src/app.ts`, `tests/api-app.test.ts`.

**Tests.** A route that throws: status 500, JSON body, CORS, `no-store`, no message or path from the exception.

**Done when.** The test passes and no other response changes.

**Result.** Done on 2026-12-24.
- The client gets `{ "error": "Internal server error", "status": 500 }` with CORS headers and `no-store`. The cause is only in the function log.
- OpenAPI lists the 500 for every endpoint, with the same schema as 400 and 404. That is the only difference in the response diff, because no recorded request fails. With a dataset that was broken on purpose, only the failing answers changed.
- One [gap](./limitations.md#error-handling) stays: Hono 4 does not pass on a thrown value that is no `Error`. The API code throws none.
- About 11,000 requests with odd ids and parameters caused no failure. It takes a bug or a broken deployment, so a preview cannot show this answer.

### 1.2 No long caching of missing files

**Problem.** Cache headers are set by path, before it is known whether the file exists. A missing explorer data file is answered with a 404 that browsers may keep for a year, a missing icon for a day.

**Change.** Set these headers in the `hit` phase of the routing table, which runs only for files that exist.

**Files.** `siteRoutes` in `scripts/build-site.mjs`, `tests/site-routes.test.ts` (its matcher has to learn the `hit` phase). Read Vercel's Build Output API page first.

**Tests.** Existing icon, script and data file: long caching. Missing ones: 404 without it. Preview deployments keep `noindex`.

**Done when.** The tests pass and a preview deployment shows the same headers.

**Result.** Done on 2026-12-24, except for the check on a preview.
- All cache headers moved to the `hit` phase. Vercel's page names the phase but not its rules, so the [deployment record](./deployment.md#cache-headers-of-static-files) says how they were found out.
- Before the change, production sent the long headers with the 404 of every kind of file: scripts, styles, search and data files, icons.
- The old and the new table were replayed with the published source code of Vercel's router. All 21,539 files of the site keep their headers, and a missing file next to each of them gets none.
- Open until the branch is pushed: the [check on a preview](./deployment.md#check-on-a-preview), including its redirects. The routing table does not mark those `noindex`; a test and this page had claimed that it marks every answer.
- After the deployment, `pnpm contract:check` reports two expected differences until 1.11 records a new baseline: the `Cache-Control` of `icons.missing`, and the body of `openapi` because of 1.1.

### 1.5 Landing and overview counts taken from the data

**Problem.** The landing's numbers are typed in by hand and count raw records. "40,878 Drops & Spoil" is the number of spawn rows. The explorer's overview also counts raw records, so it says 9,206 items while the item list has 8,771.

**Change.** Both pages read the totals of the public lists at build time. "Drops & Spoil" becomes the number of drop rows in the dataset (29,531 today).

**Files.** `apps/web/src/pages/index.astro` and its `package.json`, `apps/explorer/src/pages/[chronicle]/index.astro`.

**Tests.** The site build compares the numbers on both pages with the API's totals.

**Done when.** No number is typed in by hand, and the design is unchanged.

**Result.** Done on 2026-12-24.

| Number | Landing before | Overview before | Both now |
|---|---:|---:|---:|
| Items | 9,206 | 9,206 | 8,771 |
| NPCs | 6,472 | 6,472 | 4,354 |
| Monsters | 3,150 | 3,150 | 2,519 |
| Drops & Spoil | 40,878 | – | 29,531, only on the landing |

- All other numbers were right and stay. Nothing else in the HTML of the two pages changed, and all style sheets are byte-identical.
- The site build reads the numbers from the finished pages. A wrong, missing or unknown one stops it. [Which numbers are raw counts](./data-sources.md#every-source-row-is-accounted-for) is in the data record.
- The landing now uses the workspace packages `@l2api/api` and `@l2api/core`, as the explorer does. No package from outside was added.

### 1.12 Special abilities on the right weapon

Approved in principle. The implementation gets its own focused review.

**Problem.** [E1](./data-normalizations.md#errors): eight weapons, among them Caliburs and Lance, show no special abilities. In addition, 19 records are listed as abilities of a weapon although the game does not offer them as such ([O1, O2](./data-normalizations.md#decided-questions)).

**Model** ([D14](./decisions.md#d14-standard-special-abilities-are-options-the-others-are-items))
- `specialAbilityOptions` lists the standard Interlude abilities of a weapon. These stay hidden from the item list.
- The 17 old options become independent items that the list and the search show. Their ids, names, stats, effects, descriptions and direct access stay as they are.
- The two "for Beginners" weapons become ordinary items.
- There is no new category, response type or field.

**Change**
- The base weapon is the one the game's own soul-crystal exchange names. For 387 of the 411 standard options the name leads to the same weapon. A short documented table settles the other 24:

| Weapon | Its options | Where they are today |
|---|---|---|
| Caliburs (75) | 4696, 4697, 4698 | on placeholder 1298 |
| Great Sword (78) | 4723, 4724, 4725 | on placeholder 1299 |
| Big Hammer (89) | 4726, 4727, 4728 | on placeholder 1301 |
| Bec de Corbin (94) | 4843, 4844, 4845 | on placeholder 1302 |
| Lance (97) | 4858, 4859, 4860 | on placeholder 1303 |
| Art of Battle Axe (175) | 4753, 4754, 4755 | on placeholder 7834 |
| Dasparion's Staff (212) | 5596, 5597, 5598 | on placeholder 4905 |
| Noble Elven Bow (285) | 4816 Evasion, 4817 Miser, 4818 Cheap Shot | nowhere: they are named after "Elven Bow of Nobility" |

- A second list names the 19 records that stay ordinary items.

**Not a rule:** the lowest id as base weapon, and exactly three options per weapon. No code or test may enforce either.

**Must not change:** everything the audit marks as intentional for [special abilities](./data-normalizations.md#special-ability-sa-weapons): effects, descriptions, `statDelta`, `saveMechanic`, `pvpBonus` and the removal of duplicate options. The eight old duplicates stay hidden, as today.

**Effect.** The item list has 8,787 entries instead of 8,771: the 19 records come in, the three options of the bow go out. Every id keeps working.

**Files.** The special ability block of `buildIndexes` in `packages/core/src/data/indexes.ts`, contract, snapshots.

**Tests.** Snapshots of 75, 212 (also gets `pvpBonus`), 285, the placeholder 1298, Tallum Blade (80: Anger, Critical Poison, Haste), one old option and one beginner weapon. A test that names every weapon name that occurs more than once, so that new source data cannot change the choice silently.

**Done when.** The response diff shows changes only for the eight weapons, their seven placeholders, the bow's options, the 19 records and the 13 weapons that listed them.

**For the focused review.** The 19 records carry `baseWeaponId` today, which the contract defines as "is an option of that weapon". Recommended: leave it out for them, because that is no longer true.

### 1.14 No placeholder text on NPC skills

**Problem.** [E7](./data-normalizations.md#errors): `"none"` is published as a description, 4,917 times.

**Change.** `toNpcDetailDto` uses the same clean-up as item skills (`normalizeDescription` in `dto/skill.ts`). The description becomes `null`, which the contract already allows.

**Tests.** One NPC with a placeholder; no public description equals `"none"`.

**Done when.** The response diff shows 4,917 placeholders gone and four texts without trailing spaces, nothing else.

### 1.4 Apella exchange: real price, Clan Reputation by name

**Problem.** [E8 and E9](./data-normalizations.md#errors): the Adena price is eleven times too high, and one cost is called `#65336`.

**Change**
- The parser skips tax rows, so `required` shows the price before castle tax, like the shops do.
- Id 65336 gets the name "Clan Reputation" and no icon. It is not an item, and the contract says so.
- The explorer links an ingredient only if its page exists. The exception in `KNOWN_DEAD_LINKS` goes away.

**Files.** `readEntry` in `scripts/parse-multisell.ts`, `toItemQuantityDto` in `dto/item.ts` (`dto/shop.ts` has its own copy and should use this one), `ExchangeCard.tsx`, `check-dist.mjs`, contract (it documents the wrong rule), `multisells.json` through a rebuild.

**Tests.** Snapshot 7871; one test for all ten entries; no published item name starts with `#`.

**Done when.** Sealed Apella Helm costs 174,000 Adena, Sealed Apella Plate Armor 667,000, and no other exchange changes.

**Not included.** A field for the tax.

### 1.13 NPC identity; shops and quests of merged NPCs

**Problem.** [E2 and E3](./data-normalizations.md#errors): nine townspeople are hidden behind monsters, and shops and quests of merged records are lost.

**Change** ([D16](./decisions.md#d16-who-counts-as-the-same-npc))
- Monsters are grouped only with monsters.
- For everyone else the title is part of the identity, so Gatekeeper Verona and Weapon Merchant Verona are two NPCs.
- Shop and quests come from all merged records: one row per item and price (lowest `buyListId`), one row per quest with all roles.

**Effect.** 4,478 public NPCs instead of 4,354; still 2,519 monsters. Every id keeps working; some open a different NPC than today, the one the id really belongs to.

**Files.** `buildCleanedNpcs` in `packages/core/src/data/cleaned-npcs.ts`, `toNpcDetailDto` in `dto/npc.ts`, `buildShopResponse` in `dto/shop.ts`, contract, AGENTS.md (key decision "NPC canonical identity").

**Tests.** Snapshots of Verona (30727, 30891), Violet (31386 and monster 25329), Hermit (31615), Manor Manager of Oren (35229). For all merchants: each product of a source record is in the shop of its public NPC. The same for quests. At least as many journal entries as today (1,857) find their NPC.

**Done when.** All 17 shops and 18 quest links are reachable, and no monster changes.

**Not included.** Drops (1.10); readable NPC groups (2.4).

### 1.3 Correct `rollCount`

**Problem.** [E4](./data-normalizations.md#errors): merged copies are counted as extra rolls.

**Change.** One helper counts repeats inside a single source record. A merged NPC takes the highest count among its records, never the sum. Both directions use it.

**Files.** The reverse drop index in `indexes.ts`, `toNpcDropsDto` in `dto/drops.ts`.

**Tests.** Queen Ant (29001) drops Adena with `rollCount: 7`, and Adena's "dropped by" says the same. For every NPC and item, both directions list the same rows with the same count.

**Done when.** 358 reverse rows and 3 NPC rows lose a false count, and the seven bosses keep their real one.

### 4.0 Private look at High Five data

**Question.** Do the contracts of 1.9 and 1.10 fit High Five, or would they have to change again?

**Work.** Read NPCs, drops and quest scripts of the [pinned High Five source](./data-sources.md#planned-sources-for-other-chronicles) with throw-away scripts outside the repository, and answer:

1. Do drops with group chances fit `chance`, `rollCount` and `variants`?
2. How many quests fit "guaranteed plus alternatives", and what do the others need?
3. Is name, level and title a usable identity there?
4. Does anything need a change of an existing field, instead of a new optional one?

**Done when.** The four answers are in `decisions.md`, and the [contract drafts](#contract-drafts) are final.

**Not included.** Committed parsers or data, public endpoints. That is 4.1 and later.

### 1.10 Drops of merged monster variants

**Problem.** [E5 and E6](./data-normalizations.md#errors): 161 monsters show the added-up drops of different records, and five angels show a form without drops or EXP.

**Change.** [Draft 2](#2-drops-of-monster-variants-110), final after 4.0.

- The public record is chosen among records with loot first: with spawns, then without. Then those without loot, again spawned ones first; lowest id on a tie. Loot means any row of the drop table, so a table with spoil only counts.
- A copy without loot is left out of the cleaned view when an equivalent variant has loot. Its id still opens the monster, `/raw` still has it, and its spawns stay in the monster's spawn list.
- A monster is never left out because it has no regular spawn or no drops.
- Each variant keeps the way to its own spawn points. A spawn row already carries the `npcId` of its source record; the variant names those ids. Today 14 points shared by two variants with different loot are listed once, so the second variant's id is lost (nine monsters, for example Tasaba Lizardman Shaman). Such a point has to name both.

**Effect**
- 161 drop responses change. Their 316 other tables move to `variants`.
- Five public ids change: 20830 → 20859, 20831 → 20860, 21062 → 21063, 21067 → 21068, 21070 → 21071. The old ids still open the monster.
- The largest response is Antharas with 266 rows.

**Files.** `pickCanonical`, `rank` and `aggregateDrops` in `cleaned-npcs.ts`, the reverse index in `indexes.ts`, `api/drops.ts`, `dto/drops.ts`, `dto/npc.ts`, the explorer's `DropsTable.tsx`, `ItemSourceTable.tsx` and `SourceTable.tsx`, contract, schemas.

**Tests.** Snapshots of Bearded Keltir (20481), Treasure Chest level 21 (18265), Antharas (29019), Guardian Angel (20859), Young Squash (12774, no drops). For all monsters: `drops` equals one source record; `drops` and `variants` together contain every source row; the number of monsters stays 2,519; every spawn point of a variant can be found through its ids. Interlude has no table with spoil only, so that rule is tested with a made-up record.

**Done when.** No list mixes two records, nothing from the source is lost, and `/raw` is unchanged.

**Not included.** Showing how variants differ in stats.

### 1.8 Quest repeatability, levels and start NPCs from the client

**Problem.** [E11](./data-normalizations.md#errors): pattern matching in scripts gives missing and wrong values, although the client file has a record for all 329 quests.

**Change**
- The parser reads each client record from beginning to end instead of searching for text. A trial read all 2,049 complete records; the last one in the file is damaged and must be reported, not guessed.
- `repeatable` and `levelMin` come from the client. Level 0 becomes `null`.
- `startNpcs` come from the script. The client fills the gap for 33 quests; the other two (385, 634) need the script parser to read a list and a loop.

**Effect**
- `repeatable` changes for 56 quests: 21 to one-time (107, 115, 119, 401–418), 2 to repeatable (626, 636), 33 from unknown to known. `null` no longer occurs.
- 64 quests get a level (422 has none in the client either) and four are corrected (22, 508, 509, 510). Quest 103 changes from 11 to 10, the client's value.
- 35 quests get a start NPC, and with it a region and location where known.

**Files.** `scripts/parse-questname.ts`, `scripts/parse-quests.ts`, `packages/core/src/types.ts`, `dto/quest.ts`, contract, snapshots, rebuilt `quests.json` and `questname.json`.

**Contract.** Two sentences are replaced: script values are no longer "authoritative" over the client for these fields, and the client file does carry a maximum level (published with 2.2).

**Tests.** Snapshots 1, 105, 211, 401, new: 70, 340, 385, 508, 634. The parser reads 2,049 records and reports one damaged. Every quest has a start NPC and a known `repeatable`.

**Done when.** The response diff shows exactly the changes above, and the client/server differences are listed in [`data-normalizations.md`](./data-normalizations.md#quests).

**Not included.** Maximum level, party or solo, required quest (2.2).

### 1.9 Quest rewards with several outcomes

**Problem.** [E10](./data-normalizations.md#errors): rewards of endings that exclude each other are added up. Path to a Monk (415) promises two Khavatari Totems and twice the EXP; Sword of Solidarity (101) does not list the sword.

**Change.** [Draft 1](#1-quest-rewards-19), final after 4.0. The parser follows the branches of the code that ends the quest instead of looking at nearby lines.

**Effect** (measured with a prototype)
- 154 quests with rewards stay as they are.
- 47 have several outcomes: 22 have two, 12 three, 12 up to seven. Quest 383 makes four independent rolls.
- 5 single values are corrected (33, 115, 369, 414, 417).
- 112 have no fixed reward, before or after.
- 11 pay for handing in items, not for finishing: 354, 355, 370, 601, 605, 606, 611, 612, 620, 632 and 660. Most of today's values are right for one hand-in, but 660 adds up two random outcomes, and 605 and 611 show one of five steps.

**Files.** `extractRewards` in `scripts/parse-quests.ts`, `types.ts`, `dto/quest.ts`, `dto/item.ts` (`rewardedByQuests`), the explorer's `QuestDetail.tsx`, `Quests.tsx` and `ItemDetail.tsx`, contract, schemas, snapshots.

**Tests.** Snapshots 2, 33, 101, 115, 118, 258, 347, 369, 383, 415, one hand-in quest and the present ones. For all quests: no decision with a single outcome, no value that is the same in every outcome, and every item of an outcome names the quest in its `rewardedByQuests`.

**Done when.** The 52 changed quests are checked by hand against their scripts. That includes 17 whose outcomes contain "nothing": an empty outcome stays only if a player can really get it.

**Not included.** Rewards calculated while the script runs (28 quests), reward chances.

### 1.11 Release v1.0.0

Starts when the [gate](./roadmap.md#v100-gate) is met, so it can wait for task 2.8 of phase 2.

**Change.** Version 1.0.0, a `CHANGELOG.md` with every change for API users, the versioning section of the contract, the public docs, a new `tests/contract/production.json` after the deployment.

**Done when.** The production probe matches. The owner sets the tag.

## Contract drafts

These fields are drafts. They become final after the private look at High Five data (4.0). The rules under each draft are approved.

Both drafts only add fields: nothing is removed or renamed. Some values change, because they are wrong today.

### 1. Quest rewards (1.9)

```ts
interface QuestRewardsDto {
  // Guaranteed, the same fields as today.
  items: ItemQuantityDto[];
  adena?: number;
  exp?: number;
  sp?: number;
  // What the whole object pays for. Left out: finishing the quest.
  per?: "hand-in";
  // One entry per decision. Each entry gives exactly one of its outcomes,
  // on top of the guaranteed part. Several entries are independent.
  alternatives?: {
    decidedBy: "player" | "random" | "condition"; // condition: class, race, ending
    outcomes: QuestRewardOutcomeDto[];
  }[];
}

interface QuestRewardOutcomeDto {
  items: ItemQuantityDto[]; // [] with no other field: nothing extra
  adena?: number;
  exp?: number;
  sp?: number;
}
```

Path to a Monk (415), today and in the draft:

```jsonc
// today: both endings added together
{ "items": [{ "itemId": 1615, "count": 2 }], "exp": 6400, "sp": 5730 }

// draft
{
  "items": [{ "itemId": 1615, "count": 1 }],
  "exp": 3200,
  "alternatives": [
    {
      "decidedBy": "condition",
      "outcomes": [
        { "items": [], "sp": 4230 },
        { "items": [], "sp": 1500 }
      ]
    }
  ]
}
```

Rules:

- The present guaranteed fields stay where they are.
- Outcomes that exclude each other are never added up. A value that is the same in every outcome is guaranteed; a value that differs is written in full in each outcome, never as a difference.
- A reader can tell four things apart: finishing the quest, handing in items again and again (`per`), a choice of the player (`decidedBy`), and independent random rewards (several entries). Searching for Treasure (383) opens a chest with four separate rolls, so it has four entries.
- Items from alternatives appear in the item's `rewardedByQuests` too. It keeps one row per quest; `count` is the most that one completion or hand-in can give, and `conditional?: true` means that some outcomes give less or none.
- The quest list keeps `rewardsPreview` for the guaranteed part and says when there is more.

### 2. Drops of monster variants (1.10)

```ts
interface NpcDropsDto {
  npcId: number;
  npcName: string;
  npcIds?: number[]; // the records that share this table; left out when it is npcId alone
  drops: DropDto[]; // the table of exactly one record
  // Other records of this monster with a different table. Left out when all agree.
  variants?: {
    npcIds: number[]; // the same ids as in the monster's spawn rows
    spawnCount: number; // 0: no regular spawn; quests, events or scripts
    drops: DropDto[];
  }[];
}

// NpcDetailDto and MonsterDetailDto
mergedIds?: number[]; // all source records behind this NPC, for use with /raw

// ItemSourceEntryDto (dropped-by, spoiled-by)
npcIds?: number[]; // set when only some records of the monster have this row
```

Rules:

- Tables of different records are never joined into one, and chances and counts are never combined across records. Copies of a record never raise `rollCount`.
- Records without loot are not listed as variants.
- Reverse lists keep one row per monster, amount and chance. 5,810 of 28,845 rows apply to some variants only and get `npcIds`.
- `variants` is needed because `/raw` has no drops: without it, 4,187 rows of real records would disappear from the API.

## Open beside phase 1

- **Licensing** of the client files, the icons and the data derived from GPL sources ([details](./data-sources.md#licensing)). It has to be settled before a new chronicle dataset is published (4.2) and before anything commercial (8.3).
