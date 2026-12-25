# Known limitations and infrastructure thresholds

What the data cannot tell, which failure the API does not catch, and at which point the hosting setup needs a closer look.

- Wrong values that will be fixed are listed in [`data-normalizations.md`](./data-normalizations.md#errors), not here.
- What API clients can rely on is in [`api-contract.md`](./api-contract.md). The short public version is the docs site's Scope page.

## Data limitations

| Area | Limitation | What it means for a reader | Planned |
|---|---|---|---|
| Source | One emulator datapack, not official data | Values can differ from retail and from other databases | Cross-checks per chronicle |
| Drops | Base chance for one kill at 1× rates | Level difference, party, events and server rates are not included | – |
| Drops | Herbs come from a separate file that is not read | 608 monsters can drop herbs that their page does not list | 9.1 |
| Monsters | 1,090 have no regular spawn | They appear through quests, events or scripts, or not at all. "No spawn" does not mean "not in the game" | – |
| Spawns | `spawnlist_4s.sql` and `random_spawn*.sql` are not read | Four Sepulchers and random spawns are missing | 9.2 |
| Spawns | Grand boss respawn is `0` | The engine decides; the value is not in the data | – |
| Spawns | `respawnRandom` is a range in both directions | A raid boss with 36 ± 24 hours returns after 12 to 60 hours | – |
| Locations | Nearest hunting-zone centre within 10,000 units | Can name the neighbouring area; far places have none | – |
| Regions | The town where a player reappears after death | Not the name of the area the monster lives in | – |
| Quests | 28 scripts compute a reward while running | The amount is missing or partial | – |
| Quests | Quest 383 makes four independent random rolls | Five of the possible items are shown as if all were given | 1.9 |
| Quests | Client and server disagree on which quests are repeatable ([list](./data-normalizations.md#quests)) | The server's value is shown today, the client's after 1.8 | 1.8 |
| Quests | The journal is the client's text | It is not a walkthrough | – |
| Quest items | Which monster gives a quest item is not published | The item page shows only the quest | 3.4 |
| Exchanges | 11 of 85 exchange files | Soul crystals, dyes, manor and event exchanges are missing | – |
| Shops | Limited stock and castle tax are not published | 108 items have a stock limit in at least one shop | 9.3 |
| Recipes, skills | Visible only through items, NPCs and classes | No catalog to search | 3.1, 3.3 |
| Skills | Only simple effects are read (a fixed number or a table); enchanted levels are missing | Text is complete, numbers are not | 3.3 |
| Hennas | 9 of 180 have no name, icon or label | They need a decoder for a compressed record | – |
| Items | 33 have no icon; 4 are named `_` or `__` in the source (163, 170, 1672, 1673) | Shown as they are | – |
| Languages | English only | – | – |
| Catalog endpoints | `/quests`, `/hennas`, `/armor-sets`, `/locations`, `/classes` and `/regions` ignore query parameters | A filter has no effect and gives no error | 2.2–2.4 |

Not read from the datapack at all: fishing, manor seeds, teleports, augmentation, castles and clan halls, doors, zones.

## Error handling

An unexpected failure is answered with a [JSON 500](./api-contract.md#whats-locked). There is one gap: Hono 4 passes only `Error` objects to `onError` (`apps/api/src/app.ts`). If code throws anything else, such as a string, the client gets an empty 500 without JSON, CORS headers and `no-store`, and the cause is not in the function log.

This does not happen today. The API code throws only `Error` objects, and so do JavaScript and Node.js when something fails. Keep it that way: the gap is documented, not worked around, and a test in `tests/api-app.test.ts` describes it. According to its [migration guide](https://hono.dev/docs/guides/migrating-to-v5#non-error-throws-go-to-onerror), Hono 5 closes it.

## Infrastructure thresholds

Public limits of the Vercel Hobby plan, checked in Vercel's documentation on 2026-12-22 ([plan](https://vercel.com/docs/plans/hobby), [functions](https://vercel.com/docs/functions/limitations), [firewall](https://vercel.com/docs/vercel-firewall/vercel-waf/usage-and-pricing), [storage](https://vercel.com/docs/deployment-storage), [terms](https://vercel.com/legal/terms)). They count for the whole account, not per project. Actual usage is not recorded in this repository; how to read it is in [`deployment.md`](./deployment.md#usage-checks).

| Limit | Investigate at | Look at first | Options, if the investigation asks for one |
|---|---|---|---|
| **Commercial use** is not allowed on Hobby | Before the first ad, sponsor or paid placement | The plan's terms and the [licensing questions](./data-sources.md#licensing) | Vercel Pro (US$20 per developer seat and month) |
| 1,000,000 CDN requests a month | 70 % | Which crawlers and icon requests are behind it | Longer icon caching, a firewall rule against an abusive crawler, Vercel Pro |
| 4 hours of active CPU a month | 70 % | The cache hit rate, the raw endpoints | The heaviest responses as static files |
| 1,000,000 function calls, 360 GB-hours of function memory, 100 GB transfer, 10 GB origin transfer a month | 70 % | The same | Vercel Pro |
| 250 MB per function, unpacked | 150 MB (now 40 MB) | What the function contains | No whitespace in the packaged JSON (about 35 % smaller), one function per chronicle |
| 2 GB function memory | When High Five is added | Memory use with two datasets | One function per chronicle |
| 10 GB of stored deployments | 7 GB | How many previews are kept. One deployment is about 0.26 GB, and every chronicle adds about as much | A shorter life for previews, Vercel Pro |
| 45 minutes per build | 15 minutes (now about 2) | Which app takes the time | Parallel app builds |
| 50,000 URLs per sitemap file | High Five explorer launch (now about 14,500) | The number of pages | One sitemap per chronicle |
| 3 custom firewall rules per project, only one of them a [rate limit](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting) (in use for `/api/*`) | A documented abuse signal | Who causes it, and on which paths | Block or challenge with one of the other two rules; Vercel Pro for a separate limit on `/api/*/raw/*` |

**When a monthly limit is exceeded**, Vercel can pause the whole account until 30 days have passed, and it does not resume by itself. This is why the investigation starts at 70 %.

**A trigger starts an investigation, nothing else.** It is no automatic migration, optimisation or plan upgrade; each option in the last column needs its own decision. Below a trigger there is nothing to do.
