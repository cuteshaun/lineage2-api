# Roadmap

Approved by the owner on 2026-12-22. This is the only backlog of the project; other documents link here instead of keeping their own lists.

| For | See |
|---|---|
| The next work in detail | [`phase-1-plan.md`](./phase-1-plan.md) |
| Why the plan looks like this | [`decisions.md`](./decisions.md) |
| Data rules and known data errors | [`data-normalizations.md`](./data-normalizations.md) |
| Limits of the data and of the hosting | [`limitations.md`](./limitations.md) |

The phases below are product phases. "Phase 0–7" in [`docs/migration/`](./migration/) is something else: the finished move to one deployment.

## Goals

1. Interlude, High Five, C4 and Gracia Final, each in the public API and in the static explorer.
2. Data that is correct, complete and traceable to its source.
3. An explorer in which everything can be found: search, filters, sorting, and plain links to every page.
4. A stable v1 contract that is pleasant to build on.
5. Later: a server opening calendar, a server directory, rankings and paid placements, as a separate application.

Hono, Astro and the single Vercel deployment stay. Running costs stay minimal: Vercel Hobby, as long as it is practical and allowed.

## Progress

| Phase | Goal | Status | Finished when |
|---|---|---|---|
| 1 | Correct Interlude data | Approved. 1.0, 1.7 and 1.6 are done, and the review findings on 1.7 and 1.6 are fixed; next is the final check of the last fix | Every known wrong value is fixed or documented |
| 2 | Find things: filters, links, phones | Planned | Every catalog has fitting filters, every page is reachable through plain links, everything works on a phone |
| 3 | Recipes, crafting, skills, quest items | Planned | Recipes and skills can be listed through the API, and the planner's totals match recipes checked by hand |
| 4 | High Five | Planned; the private part starts during phase 1 | High Five passes the [checklist](#checklist-for-a-new-chronicle) and Interlude responses are unchanged |
| 5 | C4 | Planned | The same checklist |
| 6 | Gracia Final | Planned | The same checklist |
| 7 | Tools for developers | Planned | Each item ships on its own |
| 8 | Server discovery | Later | It runs as its own application and cannot affect the game site |

**Milestone v1.0.0** has its own [gate](#v100-gate).

## Order of work

1. **Phase 1.** First 1.7 and 1.6, then a stop for an independent review, then the other tasks. The contracts for quest rewards and monster variants become final after a private look at High Five data (4.0): changing a contract once is better than twice.
2. **2.8** (exact schemas), then **v1.0.0**.
3. **The rest of phase 2.** The private High Five extraction (4.1) runs beside it, one data type at a time.
4. **Phase 3.** Recipes and skills start when High Five's recipes and skills are extracted, so that their models fit both chronicles.
5. **High Five in public** (4.2, then 4.3), then **C4**, then **Gracia Final**, one at a time.
6. **Phases 7 and 8** when there is demand, and after [licensing](./data-sources.md#licensing) is settled where the table says so.

A blocked task does not hold up its phase; take the next one that is free.

## Backlog

- **Effort:** S is one small commit. M is one pull request that needs a careful review. L is several pull requests.
- **Priority:** P0 means something published is wrong, or a P0 task needs it. P1 is next, P2 later, P3 waits for evidence.
- **Status:** Done; Next (being worked on); Approved (decided, starts after the review of 1.7 and 1.6); Planned.

### Phase 1: correct Interlude data

| ID | Task | Effort | Priority | Needs | Status |
|---|---|---|---|---|---|
| 1.0 | Audit of the existing data normalizations | M | P0 | – | **Done** 2026-12-22 |
| 1.1 | JSON error for unexpected failures | S | P0 | – | Approved |
| 1.2 | No long caching of missing files | S | P1 | – | Approved |
| 1.3 | Correct `rollCount` in drop lists | S | P0 | 1.6 | Approved |
| 1.4 | Apella exchange: real Adena price, Clan Reputation by name | S | P0 | 1.6 | Approved |
| 1.5 | Landing and overview counts taken from the data | S | P1 | – | Approved |
| 1.6 | Reproducible data pipeline: source manifest, safe build, response diff | M | P0 | 1.7 | **Done** 2026-12-22, the last fix waits for its final check |
| 1.7 | Pinned toolchain, corrected documentation | S | P1 | – | **Done** 2026-12-22 |
| 1.8 | Quest repeatability, levels and start NPCs from the client | M | P0 | 1.6 | Approved |
| 1.9 | Quest rewards with several outcomes | M | P0 | 1.6, 4.0 | Approved, fields final after 4.0 |
| 1.10 | Drops of merged monster variants | M | P0 | 1.3, 1.6, 1.13, 4.0 | Approved, fields final after 4.0 |
| 1.11 | Release v1.0.0 | S | P1 | the [gate](#v100-gate) | Planned |
| 1.12 | Special abilities on the right weapon | S | P0 | 1.6 | Approved, with its own focused review |
| 1.13 | NPC identity; shops and quests of merged NPCs | M | P0 | 1.6 | Approved |
| 1.14 | No placeholder text on NPC skills | S | P1 | 1.6 | Approved |

### Phase 2: find things

| ID | Task | Effort | Priority | Needs | Status |
|---|---|---|---|---|---|
| 2.1 | One shared filter form and list component | M | P1 | – | Planned |
| 2.2 | Quest search and filters; maximum level, party or solo, required quest | M | P1 | 1.8, 2.1 | Planned |
| 2.3 | Armor set, henna and location filters | M | P1 | 2.1 | Planned |
| 2.4 | Item subtypes, readable NPC groups, monster filters | M | P1 | 2.1 | Planned |
| 2.5 | Browse pages with plain links to every page; shop index; links between docs, landing and explorer | M | P1 | 1.13 | Planned |
| 2.6 | Location pages that list their monsters | M | P2 | 2.3 | Planned |
| 2.7 | Mobile navigation, small screens, colour contrast, heading levels | M | P1 | – | Planned |
| 2.8 | Exact OpenAPI schemas for all responses; numeric `min` and `max` on drops | M | P1 | 1.8, 1.9, 1.10 | Planned |
| 2.9 | Two worked examples in the docs | S | P2 | 1.11 | Planned |

### Phase 3: recipes, crafting, skills, quest items

| ID | Task | Effort | Priority | Needs | Status |
|---|---|---|---|---|---|
| 3.1 | Recipes API and catalog | M | P1 | 2.8, recipes from 4.1 | Planned |
| 3.2 | Craft calculator with recursive material planning | M | P1 | 3.1 | Planned |
| 3.3 | Skills API and pages, with effects and enchanted levels | L | P1 | 2.8, skills from 4.1 | Planned |
| 3.4 | Sources of quest items (which monster gives them) | M | P2 | 1.8 | Planned |
| 3.5 | Global search over all names | M | P2 | 3.1, 3.3 | Planned |

For 3.4: 228 quests react to kills, and for 130 of them the item can be read from the script.
For 3.5: an index of all names is about 80 KB compressed, so no search service is needed.

### Phases 4 to 6: more chronicles

| ID | Task | Effort | Priority | Needs | Status |
|---|---|---|---|---|---|
| 4.0 | Private look at High Five data to test the phase 1 contracts | M | P1 | – | Approved |
| 4.1 | High Five extraction, private: manifest, parsers, own normalizations. From then on a manifest covers only the parsers of its chronicle and the shared helpers, no longer every `parse-*.ts` | L | P1 | 4.0 | Planned |
| 4.2 | High Five in the public API | L | P1 | 1.11, 4.1, [licensing](./data-sources.md#licensing) | Planned |
| 4.3 | High Five in the explorer | L | P1 | 2.5, 4.2 | Planned |
| 5 | C4: extraction, API, explorer | L | P2 | 4.3 | Planned |
| 6 | Gracia Final: extraction, API, explorer | L | P2 | 5 | Planned |

### Phase 7: tools for developers

| ID | Task | Effort | Priority | Needs | Status |
|---|---|---|---|---|---|
| 7.1 | Typed npm client | S | P2 | 2.8 | Planned |
| 7.2 | Bulk data files as GitHub releases | S | P2 | 1.11, [licensing](./data-sources.md#licensing) | Planned |
| 7.3 | Embeddable item tooltips | M | P3 | [request headroom](./limitations.md#infrastructure-thresholds), licensing | Planned |
| 7.4 | MCP server on top of the public API | S | P3 | 2.8 | Planned |

### Phase 8: server discovery

| ID | Task | Effort | Priority | Needs | Status |
|---|---|---|---|---|---|
| 8.1 | Server opening calendar | M, then weekly upkeep | P3 | – | Planned |
| 8.2 | Server directory and rankings | L | P3 | 8.1 | Planned |
| 8.3 | Paid placements | M | P3 | 8.2, Vercel Pro, licensing | Planned |

This is a separate application with its own storage and deployment ([D13](./decisions.md#d13-server-discovery-is-a-separate-application)). Vercel Pro is needed before the first paid placement, because the free plan is for non-commercial use.

### Data gaps without a phase

They move into a phase when somebody asks for them.

| ID | Task | Effort | Priority |
|---|---|---|---|
| 9.1 | Herb drops | S | P3 |
| 9.2 | Four Sepulchers and random spawns | M | P3 |
| 9.3 | Stock limits in shops | S | P3 |
| 9.4 | Data not read yet: fishing, manor, teleports, augmentation, zones | M each | P3 |

### Outside the code

Carried over from the earlier roadmap. Distribution makes the most sense after v1.0.0.

| Task | Status |
|---|---|
| Google Search Console ([steps](./migration/phase-7.md#google-search-console-setup-manual)) | Owner, manual |
| Analytics on the docs and the explorer (the landing has it) | Planned |
| Feedback from friends and early users | Planned |
| Answers in forum threads, contact with Lineage 2 creators | Planned |
| LinkedIn post, article on the personal site | Planned |
| One small animation or piece of art for the landing | Planned |

## v1.0.0 gate

Version 1 promises stability, so everything that changes a published value or meaning comes first. v1.0.0 can be tagged when all of this is true:

1. **Contract corrections.** Tasks 1.3, 1.4, 1.8, 1.9, 1.10, 1.12, 1.13 and 1.14 are published. The look at High Five data (4.0) shows no further change of an existing field.
2. **Reliability.** Unexpected failures answer with a JSON error (1.1), and missing files are not cached for long (1.2).
3. **Reproducible data.** The dataset is built by the pipeline of 1.6 and matches its manifest.
4. **Complete OpenAPI schemas** for every response (2.8). Writing them is the last systematic look at each field.
5. **Room to grow.** Every list of fixed values is checked for later additions, above all the item grades S80 and S84 of High Five, and NPC types. The contract says which lists can grow. It also says that unknown query parameters are ignored and may get a meaning later: six catalogs ignore them today and get filters in phase 2.
6. **Validation.** CI and the full site build with its checks pass on the release commit.
7. **Documentation.** A changelog lists every change for API users since the current version, and the public docs describe the released state.

Later additions do not need a new major version: new endpoints, new optional fields, and new values in the lists that may grow.

## Catalog plan

Catalog search looks through one list. Global search (3.5) is a separate feature.

| Catalog | Entries | Today | Phase 2 adds |
|---|---:|---|---|
| Items | 8,771 (8,787 after 1.12) | Search, type, grade, sorting | Weapon type, armor slot, category |
| NPCs | 4,354 (4,478 after 1.13) | Search, engine type, level, sorting | Readable groups (merchants, trainers, gatekeepers) instead of 54 engine types |
| Monsters | 2,519 | Search, engine type, level, sorting | Aggressive, raid boss, hunting location |
| Quests | 329 | One long table | Search, level, race, class, repeatable, party or solo, sorting |
| Armor sets | 51 | One page | Grade, heavy / light / robe |
| Hennas | 180 | One page and class pages | Stat raised or lowered, class |
| Locations | 209 | Names without links | Search, level; location pages (2.6) |
| Classes | 89 | Jump links | Nothing; the page is small |
| Shops | 264 | No index | List by NPC and town |

How it is built:

- Reuse the `ListSearch` island and merge the two filter forms it uses into one (2.1).
- Filter rules live in `@l2api/core/query`, so the API and the explorer give the same answer. New API parameters are optional.
- The browser filters static JSON; it never calls the API.
- Small catalogs keep their full table in the HTML. Large ones get browse pages with real links (2.5): 5,052 explorer pages are linked from no other page today.

## Checklist for a new chronicle

A chronicle is published only when every point is met.

1. [Licensing](./data-sources.md#licensing) and redistribution of its sources are settled.
2. A source manifest with revision, licence and checksums. Two clean rebuilds give identical files.
3. Every source row is published or left out for a written reason.
4. About 15 entities are checked by hand against a second source: items, a raid boss, drops, a quest, a shop, a class.
5. Every response matches the exact schemas, and all Interlude responses are unchanged.
6. The API tells an uncovered area, missing data, a mechanic this chronicle does not have and an empty result apart ([D15](./decisions.md#d15-the-api-tells-four-kinds-of-nothing-apart)). The explorer hides missing maps, icons and sections instead of guessing.
7. Every rule in [`data-normalizations.md`](./data-normalizations.md) is accepted, changed or rejected for this chronicle in writing. Nothing is inherited.

**Known differences of High Five:**

- Drops have group chances that must be multiplied with the item chance. Goblin (20003) drops Adena at 70 %, not 100 %.
- Grades S80 and S84 are unknown to the sorting rule and would break it.
- Raid boss times are in seconds, not hours. Recipes can have a second, rare product. 266 NPCs have no name.
- Special abilities have their own name field. Splitting names at `" - "` must not be reused.
- The explorer's URL patterns accept only letters in a chronicle name; `high-five`, `c4` and `gracia-final` do not match.

## Rules for this file

- A new idea gets a row with effort, priority and what it needs, or a line in [Rejected or postponed](./decisions.md#rejected-or-postponed).
- Update the status in the pull request that does the work.
- No dates and no time estimates.
