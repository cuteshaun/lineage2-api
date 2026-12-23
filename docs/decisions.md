# Architecture and technical decisions

What was decided, why, and what was rejected. The binding rules for daily work are in [`AGENTS.md`](../AGENTS.md); this file keeps the reasons. Add an entry when a decision changes the architecture, the data model or the public contract.

All of these are approved by the owner. Where a decision leaves details open, its text says who settles them and when.

## Overview

| # | Decision | Approved |
|---|---|---|
| D1 | One deployment: a Hono API as one function, and static Astro sites | 2026-12-22, built December 2026 |
| D2 | Stay on Vercel Hobby while it fits and is allowed | 2026-12-22 |
| D3 | Four chronicles: Interlude, High Five, C4, Gracia Final | 2026-12-22 |
| D4 | One API contract for all chronicles | 2026-12-22 |
| D5 | Normalizations are decided per chronicle | 2026-12-22 |
| D6 | Monster variants: no added-up drops, no lost monsters | 2026-12-22; fields final after task 4.0 |
| D7 | Quest repeatability comes from the client | 2026-12-22 |
| D8 | Quest rewards separate the guaranteed part from alternatives | 2026-12-22; fields final after task 4.0 |
| D9 | Every dataset has a recorded, reproducible source | 2026-12-22 |
| D10 | No new client files in the repository | 2026-12-22 |
| D11 | v1.0.0 only after all planned breaking corrections | 2026-12-22 |
| D12 | Catalog search and global search are separate features | 2026-12-22 |
| D13 | Server discovery is a separate application | 2026-12-22 |
| D14 | Standard special abilities are options, the others are items | 2026-12-22 |
| D15 | The API tells four kinds of "nothing" apart | 2026-12-22; form decided in task 4.2 |
| D16 | Who counts as the same NPC | 2026-12-22 |

The draft fields for D6 and D8 are in [`phase-1-plan.md`](./phase-1-plan.md#contract-drafts).

## Decisions

### D1. One deployment: a Hono API as one function, and static Astro sites

The data changes only with a deploy, so pages can be built in advance and one small function can serve the whole API. The explorer makes no API call while someone uses it: search and "Show more" read static JSON built from the same API responses.

Built step by step in December 2026; the measurements and cutovers are in [`docs/migration/`](./migration/). New features fit into this structure instead of changing it.

### D2. Stay on Vercel Hobby while it fits and is allowed

It is free and covers today's traffic. Two things end it: a measured limit, or commercial use, because the Hobby plan allows personal or non-commercial use only. Limits and triggers are in [`limitations.md`](./limitations.md#infrastructure-thresholds).

A trigger starts an investigation. It never starts an optimisation, a migration or a plan upgrade by itself; each of those is a decision of its own.

### D3. Four chronicles: Interlude, High Five, C4, Gracia Final

All four are committed goals, in the API and in the static explorer. They come one at a time, in this order after Interlude: High Five has the best source, C4 a usable one, Gracia Final the weakest ([sources](./data-sources.md#planned-sources-for-other-chronicles)).

Each chronicle goes through the same steps: private extraction, then the public API, then the explorer. Private extraction of High Five starts early, because its data shows whether the shared contract is right.

### D4. One API contract for all chronicles

`/api/{chronicle}/...` serves the same endpoints and response types everywhere. Something only one chronicle has becomes an optional field; it never changes the meaning of an existing one. Clients can then switch chronicles by changing one word in the URL.

Parsers may differ completely. What they share is the shape of the generated data, plus small helpers that proved useful twice. There is no general "any chronicle" framework.

### D5. Normalizations are decided per chronicle

The Interlude rules were refined by hand against Interlude data. Some are wrong elsewhere: High Five stores raid times in seconds and splits drop chances into groups. A new chronicle starts with no rules, and each one is accepted or rejected in [`data-normalizations.md`](./data-normalizations.md).

Existing Interlude behaviour that was checked stays, unless the owner approves a specific change.

### D6. Monster variants: no added-up drops, no lost monsters

The source often has several records of one monster. Approved rules:

1. A copy without loot is left out of the cleaned view when an equivalent variant has loot. A table with spoil only is loot.
2. A monster that exists only without drops stays.
3. A missing regular spawn is never a reason to hide a monster.
4. Raw records, ids, spawns and real differences between variants stay available.
5. Loot tables of different variants are never joined into one, and copies never raise `rollCount`.
6. Each variant's loot stays connected to the places where that variant spawns.

**Rejected:** ignoring copies that never spawn. Many monsters appear only through quests, events or scripts, so this would hide real drops.

### D7. Quest repeatability comes from the client

Players see the client's quest type, and it exists for every quest. The server scripts answer a slightly different question: the class quests 401–418 can be retaken until the class change, although the client calls them one-time. The differences are listed in [`data-normalizations.md`](./data-normalizations.md#quests) instead of being hidden.

### D8. Quest rewards separate the guaranteed part from alternatives

Adding up endings that exclude each other gives rewards nobody can get. Approved rules:

1. The present reward fields stay and hold the guaranteed part. Outcomes that exclude each other are nested beside them and never added up.
2. The response tells finishing the quest, a repeatable hand-in, a choice of the player and independent random rewards apart.
3. An item's list of quests includes the quests that give it only in an alternative.

**Rejected:** `rewards: { guaranteed, alternatives }`. It is more explicit, but breaks every client that reads `rewards.items`, also for the 282 quests with one outcome.

### D9. Every dataset has a recorded, reproducible source

Each chronicle gets a manifest: source and revision, checksums of everything the build reads (including client files, icons and manual overrides), the parser code and the tool versions, and checksums of the result.

- Two clean rebuilds give identical files.
- A build that fails or is killed cannot lose the last valid dataset: it stays in place, or the next build puts it back.
- A difference is never accepted silently. Someone has to ask for a new manifest.
- A data change is reviewed as a diff of the public responses.

For Interlude the source is the maintainer's existing aCis copy ([`data-sources.md`](./data-sources.md)). It is not downloaded again or replaced.

### D10. No new client files in the repository

The right to redistribute them is not established. The existing files stay, and the Git history is not rewritten, unless the owner explicitly approves it ([policy](./data-sources.md#policy-approved-2026-12-22)). Licensing has to be settled before a new chronicle dataset is published and before anything commercial.

### D11. v1.0.0 only after all planned breaking corrections

Version 1 promises stability, so every known correction that changes a published value or meaning comes first ([gate](./roadmap.md#v100-gate)). A short look at real High Five data before the gate avoids breaking the contract again right after it.

### D12. Catalog search and global search are separate features

Catalog search filters one list (items, quests, armor sets) by its own properties. Global search finds a name anywhere. They have different data and pages, so neither blocks the other. Both run in the browser on static files; the rules for lists live in `@l2api/core/query`, so API and explorer agree.

### D13. Server discovery is a separate application

Server listings change daily, are written by people, and may earn money. Game data is immutable and has none of that. The calendar, directory, rankings and paid placements therefore get their own application, storage and deployment. They may link to the game site; the game site never depends on them. The bans on a database, accounts and user content apply to the game-data applications (API, landing, docs, explorer), not to that one.

### D14. Standard special abilities are options, the others are items

A weapon's `specialAbilityOptions` lists the abilities that Interlude offers for it. The source for that is the game's own soul-crystal exchange, which names the weapon and the result. These options stay hidden from the item catalog.

Every other record with such a name is an independent item: it can be found in the catalog and keeps its id, name, stats, effects and description. That applies to 17 old options that nothing in the game gives, and to two beginner weapons. For Tallum Blade the options are Anger, Critical Poison and Haste, which L2Hub shows as well.

- The base weapon is chosen by evidence, never by a general rule such as "the lowest id".
- That every weapon ends up with three options is an observation. It is not enforced.
- There is no separate category and no new response type for the old records.

Earlier corrections of effects, descriptions, stat differences, soulshot and MP saving, PvP bonus and duplicates stay as they are ([rules](./data-normalizations.md#special-ability-sa-weapons)).

### D15. The API tells four kinds of "nothing" apart

With several chronicles an empty answer can mean different things, and a client must not have to guess:

| Case | Example | Interlude today |
|---|---|---|
| Genuinely empty | A monster without drops | `[]` |
| Missing in the source | An item without a price | `null`, or a gap listed in [`limitations.md`](./limitations.md) |
| Not part of this chronicle's game | An attribute system in Interlude | The field does not exist |
| Not covered by this project yet | A chronicle whose quests are not extracted | Does not occur |

The first two stay as they are. How the last two look in a response is decided in task 4.2, before a second chronicle is public.

### D16. Who counts as the same NPC

Monsters are grouped with monsters only, by name and level. For everyone else the title belongs to the identity as well: Gatekeeper Verona and Weapon Merchant Verona are two people in the game. Ids of merged records keep opening the NPC they belong to.

**Rejected:** only separating monsters from townspeople. It leaves 16 shops hidden, and 11 of them need no merging at all once titles count.

## Rejected or postponed

| Idea | Why not now | Reconsider when |
|---|---|---|
| Every API response as a static file | Filters and paging need the function, and its use is far below the limits | An investigation at the CPU [trigger](./limitations.md#infrastructure-thresholds) shows that it helps |
| Loading each data file only when needed | Adds moving parts for a cold start of about half a second | Cold starts or memory become a measured problem |
| ETag / 304 responses | The CDN already answers repeated requests | Measured transfer cost |
| A database or search service | Data changes only on deploy; the indexes fit in the browser | The game data stops being immutable |
| One project or function per chronicle | One deployment is simpler and has room for the next dataset | The function reaches its size trigger |
| Exact zone borders for locations | The client's border file is not decoded; the nearest centre is good enough | Someone decodes it at build time |
| Rate limiting in application code | The platform does it without running a function | Abuse the firewall cannot stop |
| Combat or skill formulas | The API publishes data, not a simulation | – |
