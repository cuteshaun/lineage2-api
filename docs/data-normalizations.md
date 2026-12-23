# Data normalizations and manual overrides

Every place where the public API deliberately differs from its source data: what the rule is, why it exists, where it lives in the code, and which tests protect it. This is the result of roadmap task 1.0, audited on 2026-12-22 against the committed Interlude dataset (checksums in [`data-sources.md`](./data-sources.md)).

Field-level promises to API clients are in [`api-contract.md`](./api-contract.md). This file explains the rules behind them.

## How to use this file

- **Before changing a rule**, find its entry. A rule marked **Intentional** stays as it is unless the owner approves the change.
- **A new rule** gets an entry here in the same pull request, with its reason and its test.
- **A new chronicle inherits nothing.** Every rule below was written and checked for Interlude only. For each new chronicle, decide rule by rule whether it applies, and record the answer here ([chronicle checklist](./roadmap.md#checklist-for-a-new-chronicle)).

| Status | Meaning |
|---|---|
| **Intentional** | Deliberate, checked against the source, keep |
| **Error** | The published result is wrong. The fix is approved and waits for its task |
| **Changes** | Works as intended today, but the owner decided on a different rule. It stays until its task is done |

The rules act in three layers:

1. **Parsers** (`scripts/parse-*.ts`) turn source files into `data/generated/{chronicle}`. The `/raw` endpoints serve NPCs, monsters and spawns from this layer; there is no raw endpoint for drops or anything else.
2. **Indexes** (`packages/core/src/data/`) group and link records in memory. This is the "cleaned" layer.
3. **DTO mapping** (`packages/core/src/api/dto/`) shapes the public responses.

The explorer adds a few display rules of its own ([below](#explorer-display-rules)).

## Findings

### Errors

Each was confirmed in the source data and, where marked, on the live API. Tasks are detailed in [`phase-1-plan.md`](./phase-1-plan.md).

| # | What is wrong | Size | Task |
|---|---|---|---|
| E1 | Eight player weapons show no special abilities. For seven, a placeholder record with the same name and a higher id takes them; for Noble Elven Bow (285), the abilities are named after "Elven Bow of Nobility". Live: Caliburs (75) has none, its placeholder 1298 has three. | 8 weapons, 24 options | 1.12 |
| E2 | A monster and a townsperson with the same name and level become one public NPC. Live: `/npcs/31386` (Violet, Grocer) returns the monster 25329. | 9 groups | 1.13 |
| E3 | A merged NPC shows the shop and quests of its main record only. Five shops cannot be reached from the public NPC: Verona (87 products), Violet (50), Kalis (32), Hermit (28), Lara (1); the other 12 records are castle manor managers who all sell the same item (Harvester). Live: `/npcs/30727/shop` is empty, `/npcs/30891/shop` lists 87 products. | 17 merchant records, 18 quest links | 1.13 |
| E4 | `rollCount` counts the same drop once per merged record, as if it rolled several times. | 358 of 28,845 rows in "dropped by" and "spoiled by"; 3 rows in NPC drops | 1.3 |
| E5 | Drop tables of different variants are added together, so a page can show more loot than any real monster has. | 161 monsters | 1.10 |
| E6 | Five angel monsters are represented by their first form, which gives no drops and 0 EXP. The second form (for example Guardian Angel 20859: 49,773 EXP) is hidden behind it. | 5 monsters | 1.10 |
| E7 | NPC skills publish the client's placeholder text `"none"` as a description. | 4,917 of 10,004 skill rows, 3,437 NPCs | 1.14 |
| E8 | The Apella exchange adds the castle-tax row to the price in full. In the game only the tax rate (at most 25 %) of that row is charged. Sealed Apella Helm shows 1,914,000 Adena instead of 174,000. | 10 exchanges | 1.4 |
| E9 | The Apella exchange's second cost is shown as `#65336`. It is Clan Reputation. | 10 exchanges | 1.4 |
| E10 | Quest rewards are summed across endings that exclude each other, and some real rewards are missed. | 47 quests with several outcomes, 5 with a wrong single value (measured with a prototype) | 1.9 |
| E11 | `repeatable`, minimum level and start NPC come from pattern matching in the quest scripts. | 33 quests without `repeatable`, 3 with a wrong one, 65 without a level, 4 with a wrong one (22; and 508, 509, 510, which show the clan's level), 35 without a start NPC | 1.8 |

### Decided questions

Decided by the owner on 2026-12-22. The behaviour changes with the task.

| # | Today | Decision | Size | Task |
|---|---|---|---|---|
| O1 | Some special abilities exist only as old records: neither the client's item text nor the game's crystal exchange offers them, and nothing sells, drops or rewards them. They are listed as options of their weapon. | They leave the option list and become independent items in the catalog, otherwise unchanged ([D14](./decisions.md#d14-standard-special-abilities-are-options-the-others-are-items)) | 17 options on 11 weapons | 1.12 |
| O2 | The "for Beginners" weapons (6354, 6355) are listed as special abilities of Falchion and Mage Staff. The client treats them as separate weapons, and the crystal exchange does not know them. | Ordinary items. Falchion is a documented contract fixture, so the contract changes with it | 2 options | 1.12 |
| O3 | Townspeople who share a name but not a title are one public NPC, for example Gatekeeper Verona and Weapon Merchant Verona. | The title is part of their identity ([D16](./decisions.md#d16-who-counts-as-the-same-npc)) | 32 groups | 1.13 |

## Special Ability (SA) weapons

A special ability is stored in the source as its own weapon, for example "Draconic Bow - Cheap Shot" (7576) next to "Draconic Bow" (7575). The API shows one weapon with its options.

Code: the SA block of `buildIndexes` in `packages/core/src/data/indexes.ts`, `toItemDetailDto` in `dto/item.ts`, `resolveSkill` in `dto/skill.ts`.

| Rule | Why | Status |
|---|---|---|
| **Grouping.** A weapon whose name contains `" - "` is an option; the text before it names the base weapon. | One page per weapon instead of four | Intentional |
| **Base lookup.** Exact name first, then lower case without apostrophes. | "Heavens Divider - X" belongs to "Heaven's Divider" (6372); 3 options need it | Intentional |
| **Several weapons with the base's name.** The last one (highest id) wins. | Not a decision; a side effect of how the index is filled. The fix takes the weapon that the crystal exchange names, not the lowest id | **Error E1** |
| **Duplicate options.** Of two records with the same full name, keep the one with more ability data (`itemSkill`, `oncrit_skill`, `oncast_skill`, `mp_consume_reduce`, `reduced_soulshot`); on a tie, the higher id. | The source holds older 4xxx records beside the Interlude 5xxx ones | Intentional: 8 duplicates dropped, all 8 confirmed against the game's exchange files |
| **Hidden from the item list.** Options are not in `/items` but keep their own `/items/{id}` with `baseWeaponId`. | Fewer near-identical rows; ids stay valid | Intentional for standard options. **Changes** for O1 and O2 |
| **Skills of an option.** `itemSkill` (split at `;`), then on-critical, then on-cast skill, without repeats. `effectChance` prefers the on-critical chance. | One readable list | Intentional |
| **`saveMechanic`.** "Miser" (saves soulshots) and "Cheap Shot" (saves MP) publish chance and amount from `reduced_soulshot` / `mp_consume_reduce`. | Their effect is not a skill | Intentional: 10 options |
| **`statDelta`.** Only for "Light" (weight) and "Quick Recovery" (reuse delay), computed against the base weapon. | Their effect is a changed item stat | Intentional: 13 options |
| **`pvpBonus`.** Every A- and S-grade weapon with options gets "+5% PvP Damage". | An engine rule for ability weapons, not per-option data | Intentional. All options carry it on 11 of 11 S-grade and 26 of 33 A-grade weapons; the 7 exceptions are mostly the old records of O1 |
| **Descriptions.** `"none"` and the bare PvP sentence become `null`; a trailing PvP clause is cut. | The PvP bonus is shown once, not on every line | Intentional |
| **Derived text for DRAIN skills.** "During a critical attack, absorbs N HP from target." | The only ability family with a clear number and no text | Intentional: 13 options. No other text is ever generated |
| **Rounding.** `add` effects: whole numbers from 1 upward, one decimal below. `mul` effects: unchanged. | Source values such as 32.05 are formula output | Intentional |

**Numbers:** 1,217 weapons; 439 with `" - "` in the name; 435 matched to 138 base weapons; 427 published options, of which 412 have skills.

**Independent check:**

- The client's item table names the ability separately from the weapon. It agrees with 436 of the 439 names.
- The game's soul-crystal exchange files (multisells 1005, 311262501 and 311262510) produce 411 options, and each one is made from exactly one weapon. For 387 of them the name leads to the same weapon. The other 24 belong to the eight weapons of E1.
- 408 of the 411 are published today; the missing three are those of Noble Elven Bow. The other 19 published options are O1 and O2.
- The 411 options belong to 137 weapons, three each. This is an observation about Interlude, not a rule: neither code nor tests may rely on it.

**Weapons of E1** (weapon ← placeholder that has its options today): Caliburs 75 ← 1298, Great Sword 78 ← 1299, Big Hammer 89 ← 1301, Bec de Corbin 94 ← 1302, Lance 97 ← 1303, Art of Battle Axe 175 ← 7834, Dasparion's Staff 212 ← 4905 (also misses `pvpBonus`). Noble Elven Bow 285 misses 4816 (Evasion), 4817 (Miser) and 4818 (Cheap Shot).

**Noble Elven Bow, checked 2026-12-22:** exchange file 1005 turns item 285 and a soul crystal into 4816, 4817 or 4818; files 310922001 and 311262509 turn each of them back into 285. Weight, price, crystals and base stats of the four records are the same. Only the name differs.

**Options of O1** (in none of the exchange files): Tallum Blade 4720–4722, Halberd 4862, Stiletto 4767, Crystal Dagger 4776, Dark Elven Dagger 4764, Demon Dagger 4782, Bloody Orchid 4783, Hell Knife 4786–4788, Blood Tornado 4807 and 4808, Carnage Bow 4833, Meteor Shower 4756 and 4758.

**Left as they are:** 4903–4905 and 5629–5631 are nameless old duplicates in both the datapack and the client. Redemption Bow - Event Use (9141) has no base weapon.

**Tests:** item snapshots 6367, 6370, 6372 (apostrophe), 72, 7575, 288 (duplicates), 164 (DRAIN), 287, 213, 68, 6579, 305. **Not covered:** several weapons sharing the base's name.

**History (2026):** 76addb9, 60b5f23, 1d0e78b (17 April); d420b31 (19 April); 189b7eb, e1421bc, 35861c6, a57f794, f29f82a, 9b913a6 (21 April); e37c133, PvP bonus (22 April); 40d5178, d6dc2e3 (23 April).

**Interlude only:** the `" - "` naming and the "+5% PvP" rule. High Five keeps the ability name in a separate field, so name splitting must not be reused there.

## Items

Code: `scripts/parse-items.ts`, `scripts/parse-icon-mappings.ts`, `dto/item.ts`, `packages/core/src/data/indexes.ts`.

| Rule | Why | Status |
|---|---|---|
| Item identity is the item id. Items with the same name are never merged. | 1,594 items share 362 names and are different items | Intentional |
| `type` in lower case; `grade` from `crystal_type`, `"none"` when absent | Stable filter values | Intentional |
| Attributes the parser does not know are kept in `properties` and `stats` (first value wins) | Nothing is lost silently; the SA rules read them | Intentional |
| Items without a usable name are skipped | Only 749 and 980, both named "0" in the source | Intentional |
| Type-specific fields sit in groups and are left out when they do not apply. `null` means "missing in the source" and is used for `weight`, `price`, `material` and `iconFile` only. | Tells "unknown" from "not applicable" | Intentional |
| Body slots get readable names (`BODYPART_LABELS`) | `lrhand` → "Two-handed" | Intentional |
| Icon names come from the client's item tables and are published only if the image exists; otherwise `null` | No guessed icons; 33 items have none | Intentional |
| Recipe: one row per recipe scroll in `craftedBy`; a scroll with two recipe records keeps the last | Only scroll 5008 has two, and they are identical | Intentional |

**Tests:** 26 item snapshots, the item list, `/meta` counts. **History:** 542f680 (16 April); 20bc57e, 84554e4, acd678c (17 April); a1f676d, field groups (6 May).

## NPC and monster grouping

The source has many copies of one NPC. The cleaned layer shows one record per NPC; `/raw` keeps all of them.

Code: `packages/core/src/data/cleaned-npcs.ts`; the monster types are `MONSTER_NPC_TYPES` in `packages/core/src/query/list-query.ts`.

| Rule | Why | Status |
|---|---|---|
| **Identity is `(name, level)`**, exact spelling | The same name at another level has other stats and drops (c9133c5) | Intentional for monsters. **Error E2** where a monster meets a townsperson; **changes (O3)** for titles |
| **Public record:** first the one with spawns and drops, then spawns only, then drops only, then neither; lowest id on a tie | The version a player meets | Intentional. Picks the wrong form for five angels: **Error E6** |
| Any merged id opens the same public NPC | Old and raw ids stay valid | Intentional |
| NPCs without a name are skipped | Only 32110 | Intentional |
| Spawns of all copies are combined; identical points count once. Each row keeps the id of its source record | One map per NPC; 40,878 source rows become 40,470 | Intentional. At 14 points of nine monsters two variants with different loot meet, and only one id is kept; 1.10 names both |
| Drops of all copies are combined | Meant to lose nothing, but mixes different tables | **Error E5** |
| Shops and quest links use the main record's id only | Not a decision; shops and quests were added later | **Error E3** |
| References from quests and shops keep the id of the source record | They name the exact copy; the link still opens the public NPC | Intentional |
| "Monster" means one of 11 NPC types | One definition for `/monsters`, `/meta` and the explorer | Intentional |

**Numbers:** 6,472 source records, 4,354 public NPCs, of which 2,519 are monsters. 518 groups have more than one record: 313 with monsters, 205 without.

**Differences inside monster groups:**

- 221 of the 313 differ in stats, most often EXP and SP. These differences are visible in `/raw` only.
- In 208 groups several records have drops. 47 groups share one table; 161, all monsters, have different ones. Most have two tables; Alpine Kookaburra, Alpine Buffalo and Alpine Cougar have 21 each, one per feeding stage.
- 32 groups hold 33 monster records without drops next to one that has them. 13 of the 33 have spawns of their own.
- No Interlude monster has spoil only. If one appears in new data, its table counts as loot.

**Monsters that must not disappear:** 513 public monsters have no drops, and 444 of them are the only record of that name and level. 1,090 have no regular spawn, and 653 of those do have drops: they come from quests, events or scripts.

**Groups of E2** (name, level): Treasure Chest 52, Vampire Soldier 71, Vampire Adept 72, Vampire Magister 73, Vampire Warlord 73, and Violet, Kurstin, Mina and Dorian 70. Without them there are 4,363 public NPCs; the number of monsters stays 2,519.

**Groups of O3:** eleven named people with two roles (Verona, Lara, Kalis, Virgil, Evelyn, Aren, Tate, Andromeda, Dorothy, Roy the Cat, Miss Queen), the Festival Guides per level band, the Monster Race Guides per town, and castle staff per castle.

**Tests:** snapshots of Darin (30048), Hatar (27059), Grim Wolf (22001), Queen Ant (29001), Young Squash (12774, no drops). **Not covered:** groups with different drops, monster and townsperson with one name, shops and quests of merged NPCs.

**History:** 38397c8, 4b930b6, cb9229e (14 April); c5d746e, 2b8e7fa (16 April); c9133c5, level added to the identity (19 April).

## NPC details

Code: `toNpcDetailDto` in `packages/core/src/api/dto/npc.ts`.

| Rule | Why | Status |
|---|---|---|
| **Race** is read from the level of skill 4416 through a fixed table of 24 races, each with a chosen icon | The source has no race field; the table matches the engine's own list | Intentional |
| **Hidden skills:** 4408 and 4410–4414 (stat modifiers, armor type) and 4416 (race) | Engine bookkeeping, not abilities | Intentional |
| A boss skill named after the boss gets the boss icon; other skills without an icon get a default one | NPC pages only; class pages never invent icons | Intentional |
| HP, MP and attack/defence values are rounded to whole numbers | Source values such as 300.8 are formula output; `/raw` keeps them | Intentional |
| `isAggressive` means an aggro range above 0; `behavior` is left out for the 7 NPCs without AI data | Absent is not "passive" | Intentional |
| A start NPC is not also listed as a "talk" NPC of the same quest | It is implied | Intentional |
| The clan name used for assist is not published | An engine label, not game content | Intentional |
| Skill descriptions are published as they are in the client | Item and class skills drop the placeholder `"none"`; NPC skills do not | **Error E7** |
| No simulated stats (cast speed, accuracy, evasion) and no rescaling to match other databases | The API follows its source | Intentional |

**Tests:** NPC and monster snapshots. **Not covered:** placeholder text. **History:** 41bff64, 620d39e, 687ef43, 8796573 (20 April); 7be131a (6 May).

**Interlude only:** skill id 4416, the hidden skill ids and the race numbers.

## Drops and spoil

Code: `scripts/parse-drops.ts`, `packages/core/src/api/drops.ts`, `dto/drops.ts`, the reverse index in `indexes.ts`.

| Rule | Why | Status |
|---|---|---|
| Source category −1 is spoil, 0 is Adena, everything else is a regular drop | How the engine uses the categories | Intentional |
| Adena (item 57) always has type `adena`, whatever its category | 47 rows sit outside category 0 | Intentional |
| `chance` is the source value ÷ 10,000, in percent, for one kill at normal (1×) rates | Matches how the engine rolls: a category is rolled once and then picks one item, spoil items are rolled one by one | Intentional |
| `chanceDisplay` switches to "1/X" below 0.01 % | Readable rare drops | Intentional |
| Order: Adena, regular, spoil; then highest chance first | Reads like a loot table | Intentional |
| **`rollCount`:** the same item, amount and chance in several categories of one monster is one row with a count | Seven epic bosses really drop Adena several times (Queen Ant ×7, Core ×6, Orfen ×6, Antharas ×7, Zaken ×8, Valakas ×10, Scarlet van Halisha ×7) | Intentional |
| The reverse lists ("dropped by", "spoiled by") count merged copies as extra rolls | Not a decision | **Error E4** |
| Chances above 100 % are published as they are | Two rows, both Antharas (item 8620: 200 % and 148.76 %) | Intentional |

**Checked, no effect today:** spoil and regular rows with identical values would be joined into one, but no NPC has such a pair.

**Tests:** drops of Grim Wolf; reverse lists of items 1834, 19 and 1984. **Not covered:** any row with a `rollCount`, and agreement between the two directions. **History:** 3e34681, b91988d, 40a7700 (17 April); 83e1e9a, 5410951 (19 April).

**Interlude only:** the category numbers and the ÷ 10,000 scale. In High Five a group chance and an item chance must be multiplied: Goblin (20003) drops Adena at 70 %, not 100 %.

## Spawns, regions and locations

Code: `scripts/parse-spawns.ts`, `scripts/parse-regions.ts`, `scripts/parse-huntingzones.ts`, `dto/spawn.ts`, `dto/location.ts`.

| Rule | Why | Status |
|---|---|---|
| Three source tables (regular, raid boss, grand boss) become one list | One spawn model | Intentional |
| Raid boss times are converted from hours to seconds | Regular spawns are already in seconds; checked in the engine code | Intentional |
| Grand boss respawn is `0` | The engine controls it; `0` means "not in the data" | Intentional |
| Rows at (0,0,0) are skipped | A placeholder; only Frintezza | Intentional |
| `spawnlist_4s.sql` and `random_spawn*.sql` are not read | Other formats with other meaning; see [`limitations.md`](./limitations.md) | Intentional |
| **Region** is the town where a player reappears after death, by map tile. The names come from a comment in the source file. | The only region table in the source | Intentional |
| **Location** is the nearest hunting-zone centre within 10,000 units, ignoring height | The client file has centres only, no borders | Intentional |
| Zones centred at (0,0,0) are dropped, `minLevel` 0 becomes `null`, spaces in names are cleaned | Eleven "territory" records have no position | Intentional |
| An NPC's main region and location are the most frequent ones among its spawns, lowest id on a tie | Stable and explainable | Intentional |

**Tests:** regions (snapshot and parser), locations catalog, Cruma Tower, Darin. **Not covered:** the spawn parser. **History:** 1b9b62c, a1e07ca, ce4523e (14–15 April); 7c82c4b, locations (4 May); c4851f9, override (6 May).

**Interlude only:** hours for raid bosses (High Five stores seconds) and the map-tile origin.

## Exchanges (multisells)

Code: `scripts/parse-multisell.ts`, `dto/shop.ts`, `dto/item.ts`.

| Rule | Why | Status |
|---|---|---|
| **Allow-list:** 11 of 85 source files, 210 of 8,320 entries | Quest, crop, SA, dye and event exchanges need their own presentation | Intentional |
| Exactly one product per entry; a listed file that is missing or has no NPCs stops the build | The response shape promises one product | Intentional |
| Adena rows of one entry are added together | Meant to show one price | **Error E8**: it adds the tax row in full |
| An unknown item id is shown as `#id` | A visible gap instead of a crash | Intentional; for 65336 it hides Clan Reputation: **Error E9** |
| Exchanges appear on both items (`exchangeFrom`, `exchangeFor`) and on the NPC's shop | Each direction answers a player's question | Intentional |

**The allow-list:** Blacksmith of Mammon 311262504–311262508 (unseal and reseal A and S grade), town blacksmiths 1002 and 1003 (B grade), Apella 1235 (clan armor), Luxury Shop 300974001, 300984001 and 300984002.

**The tax rule in the game:** the exchange applies `tax row × castle tax rate`, only when the list allows taxes and the castle has an owner. The rate is at most 25 %. Apella is the only listed exchange with tax rows. For the helm that means 174,000 Adena plus 0 to 435,000 tax.

**Tests:** items 2382, 5293, 5710 and 7871 (which locks the wrong total). **Not covered:** the Luxury Shop, the parser. **History:** 6db2983, Mammon (27 April); 0c401c7, the other files (29 April).

**Interlude only:** every file id in the allow-list, and 65336 for Clan Reputation.

## Shops (buy lists)

Code: `scripts/parse-buylists.ts`, `buildShopResponse` in `dto/shop.ts`.

| Rule | Why | Status |
|---|---|---|
| Lists with NPC id −1 are skipped | 212 of 675 lists are for administrators | Intentional |
| Prices are the source prices; castle tax is not added | It depends on the server's castle owner | Intentional |
| An NPC that sells an item in two lists at one price appears twice in `soldBy` | Faithful to the source; 634 pairs, 71 items | Intentional; low-priority clean-up (task 1.13 joins them on the NPC side) |
| Limited stock (`count`, `restockDelay`) is not published | 1,553 products of 108 items; no field for it yet | Known gap ([`limitations.md`](./limitations.md)) |

**Tests:** Lector (30001), Pinter (30298). **History:** 6db2983 (27 April), 0c401c7 (29 April), 8de7168 (1 May).

## Quests

Code: `scripts/parse-quests.ts`, `scripts/parse-questname.ts`, `dto/quest.ts`.

| Rule | Why | Status |
|---|---|---|
| **Rewards** are the give-item calls within 20 lines before or 5 lines after an `exitQuest` call, added up | A first approximation without reading the code's structure | **Error E10** |
| Items the quest registers as its own (`setItemsIds`) are not rewards | The engine removes them at the end | Intentional |
| Adena is a separate number, not a reward item, but appears in "rewarded by quests" of item 57 | It is a currency; the item page stays useful | Intentional |
| `repeatable` from the first `exitQuest(true/false)`; minimum level from the smallest level check | Pattern matching in Java | **Error E11** |
| Only positive race conditions are published | "Not an Orc" is not a race list | Intentional |
| `questItems` have no count | The source lists ids only | Intentional |
| The client's journal text is published as journal text; a trailing `\n` marker is removed, inner ones stay | It is what players see; it is not a guide | Intentional |
| Journal NPCs are found by name or by "title name" | "Gatekeeper Roxxy" and "Roxxy" are one person; 1,857 of 2,049 entries resolve | Intentional |
| The script's file name is not published | An implementation detail | Intentional |

**Client and server disagree on repeatability** (client value preferred, by [decision D7](./decisions.md)):

| Case | Quests |
|---|---|
| Server allows retakes until the class change, client says one-time | 401–418 |
| Server one-time, client repeatable | 340, 626, 636 |
| Our parser read the wrong `exitQuest` | 107, 115, 119 |

Client and server ask for the same minimum level wherever both have one. The only exception is quest 103: level 11 on the server, 10 in the client.

**Tests:** quests 1, 105, 211, 401 and the full list. **History:** 11fb489, 9127102 (30 April); a61c4fd, baf5f06, 2ab89ed (4–6 May).

## Skills, classes, armor sets, recipes, hennas

| Area | Rule | Why | Status |
|---|---|---|---|
| Skills | Only fixed or table-based `mul` / `add` effects are read; `<effect>` blocks and conditions are not | No formula simulation | Intentional |
| Skills | Enchanted levels (+1 to +30) are not parsed | Needs its own model (task 3.3) | Known gap |
| Skills | Text comes from the client file | The server has no player-facing text | Intentional |
| Classes | Name, race, type and parent come from the engine's class list | Survives reorganised class files | Intentional |
| Classes | The spellbook is shown on the skill's lowest level only | A book is used once | Intentional |
| Classes | No default icons; missing values are left out | "Not in the data" stays visible | Intentional |
| Armor sets | The id is the position in the source file | The source has no id. Two sets are both named "Mithril Robe Set" (3 and 8) | Intentional |
| Armor sets | No page per set; the full set is inside each piece | The catalog has 51 sets | Intentional |
| Recipes | The success rate is the source value; 180 are below 100 %, 448 list their own scroll as an ingredient | Follows the source | Intentional |
| Hennas | Name, icon and label come from the client file; 9 of 180 (ids 172–180) stay `null` | Their records use a compression we do not decode | Intentional |

**Tests:** classes 0, 4, 90; all 51 armor sets; hennas 1, 7, 37, 171, 172, 180. **Not covered:** the skill and recipe parsers. **History:** armor sets ed9eff2 to 067ccd7 (26–27 April); classes b5aa20a, 7f7cd51 (28–29 April), 3a6b2a6 (6 May); hennas 9b09971 (4 May).

## Lists, sorting and search

Code: `packages/core/src/query/list-query.ts`, shared by the API and the explorer's browser search.

Grades sort as none, D, C, B, A, S, not alphabetically. Text uses `en-US` order. Missing values come last, and ties go to the lower id, so pages never overlap. `limit` defaults to 50 (25 for item sources) and is capped at 200. All **Intentional**; covered by list snapshots and `tests/explorer-search.test.ts`.

**Interlude only:** the grade list. High Five's S80 and S84 are unknown to `gradeRank` and would break sorting.

## Manual overrides

| Override | Content | Rule for adding |
|---|---|---|
| `data/manual-fixes/interlude.json` | Empty. Item and NPC entries would be applied by the parsers; `drops` entries are not read by any parser. | Evidence and an entry in this file |
| `PRIMARY_LOCATION_OVERRIDES_BY_NPC_ID` (`dto/location.ts`) | Queen Ant (29001) → The Ant Nest (34). The nearest centre is Wasteland (8,845 units); the nest's is 12,846 away. | Measured distances and proof that the rule fails |
| `ALLOWED_MULTISELL_IDS` (`parse-multisell.ts`) | 11 files, listed above | A player-facing reason per file |
| `SUPPRESSED_SKILL_IDS`, `RACE_BY_LEVEL`, `RACE_ICON_BY_LEVEL` (`dto/npc.ts`) | See [NPC details](#npc-details) | Check against the engine |
| `KNOWN_DEAD_LINKS` (`apps/explorer/scripts/check-dist.mjs`) | `/interlude/items/65336` | Goes away with task 1.4 |

None of these is scoped to a chronicle in the code. That has to change before a second dataset is served (task 4.1).

## Explorer display rules

Code: `apps/explorer/src/views/ItemDetail.tsx`, `apps/explorer/src/lib/site.ts`.

- **Shared bonus:** effects that every option of a weapon has are shown once above the list; the PvP bonus always is.
- **Hidden effects:** the three PvP multipliers, and any stat without a readable label.
- **Aliases:** each merged NPC id has a page that redirects to the public NPC.
- **Unique titles and descriptions:** pages that share a name get their id or level added; the build fails on a duplicate.

## Chronicle assumptions in the code

To review before any second chronicle is published:

| Assumption | Where |
|---|---|
| `source: { project: "acis", chronicle: "interlude" }` on every record | `types.ts`, `parse-items.ts`, `parse-npcs.ts`, `parse-drops.ts` |
| Path of the client skill text file | `parse-skills.ts` |
| Multisell file ids; Clan Reputation id 65336 | `parse-multisell.ts` |
| `" - "` marks a special ability; "+5% PvP" for A and S grade | `indexes.ts`, `dto/item.ts` |
| Race skill 4416 and hidden skill ids | `dto/npc.ts` |
| Monster type list; grades none to S | `query/list-query.ts` |
| Drop categories −1 and 0; chance ÷ 10,000 | `api/drops.ts`, `dto/drops.ts` |
| Raid boss times in hours | `parse-spawns.ts` |
| Map-tile origin; the Queen Ant override | `parse-regions.ts`, `dto/location.ts` |
| One chronicle in the explorer; URL pattern accepts only `a–z` in a chronicle name | `apps/explorer/src/lib/site.ts` |
