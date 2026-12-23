# Data sources, provenance and licensing

Where the data comes from, which exact version, how to rebuild it, and what is known about the right to use it. Recorded on 2026-12-22.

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

## Datapack: aCis 382

| | |
|---|---|
| Project | aCis, an Interlude server emulator, folder `aCis_382_LATEST_STABLE` |
| Where the copy came from | Subversion, `https://svn.code.sf.net/p/l2jopensource/projects`, path `Interlude/L2J_aCis/aCis_382_LATEST_STABLE` |
| Revision | r1, 2020-04-11 21:50:31 UTC, repository id `86595f6d-a42f-4182-a865-548ef68c1f44` |
| Checked | All 576 files the build reads match the checksums Subversion recorded |
| Not confirmed | That repository is a third-party collection. Nothing shows that it equals an official aCis release |

The maintainer keeps a local copy. It is not in this repository and does not need to be downloaded again. `scripts/chronicle-sources.ts` expects it at `../aCis_382_LATEST_STABLE`, next to the repository; until task 1.6 makes the path configurable, `pnpm build:data` works only with the folder in that place.

**Digest of the inputs.** SHA-256 over the sorted list of file checksums, so one changed byte or file name changes it:

| Input | Files | Digest |
|---|---:|---|
| All inputs | 576 | `09041c431a191e2188f144c47176c1063e955dfe7d524b43a2b415d2a61d167a` |
| `data/xml/items` | 93 | `7353c8b4bfefe2930c47f41b83358c3fff86e42508524bf13556550db36dca18` |
| `data/xml/npcs` | 16 | `893eb6a5dcad1190f15d7afedc3332e45040dc10928a6f1ee2b08c535dae75dd` |
| `data/xml/skills` | 33 | `b2287f79c7b216e2e080dd374a5d63ed52101604f46203dcc4fee7e25f609b84` |
| `data/xml/multisell` | 85 | `5a2776a5a4dec59e2da25dbc3c2d318c2c2fb3b4b787391acd30fcf4edeb8a27` |
| `data/xml/classes` | 9 | `6887f6ce5794e56ac63f37d7612e79b2cbd500883dfa213eabea4bf3dcac7c96` |
| `scripting/quests` | 330 | `08f8b3d853ce604a49b06a94a712e41338b45ce8e83b94d25987fa4a18e2d114` |

The other ten inputs are single files; task 1.6 records them in the source manifest. To check a folder, run this inside `aCis_382_LATEST_STABLE`:

```bash
export LC_ALL=C
find aCis_datapack/data/xml/items -type f ! -name .DS_Store | sort | tr '\n' '\0' | xargs -0 shasum -a 256 | shasum -a 256
```

## Generated dataset

The committed JSON is reproducible: on 2026-12-22 two full rebuilds from the inputs above gave all 16 files byte for byte.

| File in `data/generated/interlude` | SHA-256 |
|---|---|
| `armor-sets.json` | `61a01ec35162ebf064b655b0a9c69e06085a4c7cfd281586d32ae401127296dc` |
| `buylists.json` | `7f479eadb0c5fd70124f23a25dead64b42c4dc0b314a9c44702d429321f8802d` |
| `classes.json` | `63f2dcaf72599fe7474b9d26e45babb2df1e596ff727db84b2c0cb239d2ea602` |
| `drops.json` | `ea0a341f14ad2a42335e4c5153c05338110e518fe0811139f7fa39fa93e6a53f` |
| `hennas.json` | `7a12c427d1370a99e03237fecdfa08cf4056f04c0b1beee25c892e360bc38e8d` |
| `huntingzones.json` | `c9b32b4639d3cf33983316d9e5afad80a3f9be76e58b1db8ebc8a789e7b38620` |
| `items.json` | `f952588ff18e06a8728605d4ff5d30a0a876a77414ee1ac4160f47a7bf1fa14c` |
| `multisells.json` | `f8877dfaebb34877ed11eaa187c6f9250f680a35a26b590a33d0bc2d980b3c37` |
| `npcs.json` | `f93a537b5dee9fd8645043e5d90a9b627e0bc0647070fa214c9e9ba21182acdc` |
| `questname.json` | `d341592827f55031ac4711efb23d143cb3eab3823582937e48a9d9e711b1f678` |
| `quests.json` | `8669f20cae030f31f5963317b9ddc9012d47cefb55eae4c7cf3c33972af4ce37` |
| `recipes.json` | `9d66660e23a42b715d5048ae6133bdca11eea5435e975edef101f13f06b080e2` |
| `regions.json` | `938d5c6ae126c4a63bf1c3a000650fc511d311f818115b74dabffa753b404aa5` |
| `skills.json` | `059f77a51fb0b9808483aa4a96c5625d86baab44f4947b1bc6cc6d2e1cb24415` |
| `spawns.json` | `7405089090eeb2c82e2d4814387e3ac6f2a953cb113e6adedc68889da7938f11` |
| `spellbooks.json` | `6155ea1f045ea88cf08fff5cf98d734428ebbb8f71fa97ba38b74db465bf6eda` |

These are the values before any Phase 1 change. From task 1.6 on, the manifest `data/sources/interlude.json` and CI hold the current ones; this table then moves there.

## Client files

Sixteen files of an Interlude client are committed in `data/datapack/interlude`. The build reads seven.

| File | Read by the build | SHA-256 |
|---|---|---|
| `armorgrp.dat` | yes, icons | `de3453eadf2b5dbcd528164fd65816e5a51035bd159f032f54e6d17663e3e332` |
| `etcitemgrp.dat` | yes, icons | `5ac249dcc91eaefa40497ae714dc4f22a989407a57d68c3b8cf902c16d79f2f2` |
| `weapongrp.dat` | yes, icons | `48032674ba559479d3ccf9e40fc363c29f1454d49ca7a1c6e0f5f52ce2a1f742` |
| `skillname-e.dat` | yes, skill text | `9de3f6ad1353e9c1021f942dcd9c7c059d7464956b21ca6a2ef169c0f368d77e` |
| `questname-e.dat` | yes, quest text | `c560d2705bb9ac061240fed573859b63232f8f040763c656bab4361cb4a566e5` |
| `huntingzone-e.dat` | yes, locations | `94988c685dc1816bf5f29b17aa143d27657bceb42213b0c0716c071efaadbf71` |
| `hennagrp-e.dat` | yes, henna names | `50bd78a94b0f0f90f8ed969821c6b8342767c9768807aaf3ad1210edbc127178` |
| `itemname-e.dat` | no; used by one audit script | `87b34cbfcf9d21443cc8bfad4ecce74df661043f917affa55ba76107dccb5fcd` |
| `classinfo-e.dat` | no | `f1e2d0bf4d35dd3acc1db40fb49ea82ca6188af49a052e87464d848d2f2b992c` |
| `npcgrp.dat` | no | `8167039fbb279157e82566c28659e21813228c4b5a97a678ed611277a8aca762` |
| `npcname-e.dat` | no | `9234b8177e54bb39c10829be9e897a30aebbb9e9d5dba015b864fb180e8d872e` |
| `raiddata-e.dat` | no | `d2099429fb7fcaf6c876003cb39ca573626260c284806bb77b720c81014a345f` |
| `recipe-c.dat` | no | `d268db058795462751478cc8a2b195677a27818cc15b14abeee3743a37064e3d` |
| `skillgrp.dat` | no | `1291ee35973951723479500e7643f1e261701db033fd94b291ccfcd2591d141a` |
| `symbolname-e.dat` | no | `319635bbd8b48b212f89c6fc0d934648725e486b6949655019361a6a65632bbe` |
| `zonename-e.dat` | no | `07be9f380b051f02d76ac31dc0bedeb0b692a09aa31a7f71963ddcb75666e5e9` |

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
- Nine of the sixteen client files are not needed for a build. If the owner decides to reduce the exposure, these can go first without changing any output. The other seven could move to the maintainer's machine once task 1.6 records their checksums.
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
