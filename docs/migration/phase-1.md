# Phase 1 — Architecture validation and proof of concept

Status: **validated locally; not yet validated on real Vercel.** The PoC code is on the `poc/phase-1` branch, which is pushed to GitHub; its first preview built the Next.js app, not the PoC. The branch is not meant to be merged.

All measurements were taken on Apple silicon (Node 22.16). The Vercel Hobby build machine (2 vCPU, 8 GB) is slower, and its build times were not measured in this phase.

## What was built

| Path (`poc/phase-1` branch) | Purpose |
|---|---|
| `src/lib/query/list-query.ts` | List filtering, sorting, pagination and monster classification moved out of `indexes.ts` into a pure module with no Node dependencies. The API uses it, and so does the explorer island. Collation is pinned to `en-US`; ordering was checked against the old code and is identical |
| `poc/api` | Hono 4.13.23. All 31 existing handlers mounted unchanged. `app.ts` does not start a server; the `node.ts` and `vercel.ts` adapters are separate. esbuild bundle: 262 KB |
| `poc/explorer` | Astro 6.3.1 + `@astrojs/react` 5.0.7 + React 19.2.4 (the versions already in the workspace). The existing explorer pages are rendered at build time with data from Hono via `app.request()`, no network |
| `poc/docs-base` | The unchanged `apps/docs`, built under `base: /docs` with a separate config |
| `poc/deploy` | Assembles the single deployment (option D), plus a local emulator driven by the route table that `vercel build` compiles |
| `poc/scripts` | `dist` analysis, search parity against the API, id coverage, redirect-rule compression |

The explorer code was copied into `poc/explorer/legacy` from the Phase 0 explorer commit (`416342e`). Two edits: `ItemSourceTable` and `NpcsTable` link monsters to their canonical URL. `next/link`, `next/navigation`, `next/image` and the API client are swapped at resolve time. This is a PoC shortcut; Phase 3 ports the pages properly.

## 1. Static generation benchmark

**Page coverage.** Today's explorer answers more URLs on demand than the list endpoints enumerate:

| Route | Answers 200 | In the list endpoint | Static treatment |
|---|---|---|---|
| `items/{id}` | 9,206 | 8,771 | 9,198 pages: 427 SA variants found via weapons' `specialAbilityOptions` |
| `npcs/{id}` | 6,472 | 4,354 | 1,835 NPC pages; 2,118 alias ids → redirect stubs |
| `monsters/{id}` | 3,150 | 2,519 | 2,519 pages; 631 aliases → stubs |
| `npcs/{monsterId}` | 2,519 | — | one regex 308 rule (see section 4) |

8 SA variants are not referenced by any API relation and are linked from nowhere, so they have no page.

**Builds:**

| Build | Time | Peak RSS | Files |
|---|---|---|---|
| 1,000-page sample (proportional by type, always including the heaviest: `items/5575`, `classes/16`, `npcs/31075/shop`, `monsters/21470`, `quests/214`) | 3.7 s | 0.91 GB | 1,030 |
| Full explorer | **14.1 s** | **1.18 GB** | **17,165** |
| Docs under `/docs` | 4.5 s | 0.81 GB | 39 |
| `vercel build` of the whole assembled site (CLI 68.6.0) | 10.4 s | 0.42 GB | 21,210 static |

The full explorer is 201 MB uncompressed, 32.2 MB gzip, 29.7 MB brotli. It contains:

- 13,817 pages;
- 2,749 redirect stubs;
- a sitemap of 14,243 canonical URLs;
- 3 search indexes;
- 154 "Show more" JSON artifacts;
- 10 JS chunks.

**HTML size:** p50 7.5 KB, p95 32.8 KB. 34 pages exceed 200 KB; the largest is `classes/16` (447.8 KB, 8.4 KB brotli).

| Page | Today (Next.js) | Static | Static, brotli |
|---|---|---|---|
| `items/57` | 162.8 KB | 77.3 KB | 4.2 KB |
| `items/5575` | 660.6 KB | 270.5 KB | 3.8 KB |
| `npcs/31075/shop` | 844.0 KB | 350.4 KB | 6.3 KB |
| `classes/2` | 1,084.5 KB | 445.9 KB | 6.4 KB |
| quests catalog | 793.1 KB | 310.5 KB | 9.7 KB |
| `monsters/18119` | 71.3 KB | 75.7 KB | 3.4 KB |

Monster pages did not get smaller. The spawn-map island serializes its data into an attribute: 9.3 KB per page on average, 64.9 KB on `18119`, 13 MB across 1,429 pages.

**JavaScript:**

- Every page loads only the island loader: 1.1 KB gzip.
- React (56.5 KB gzip) loads after idle only where an island exists: 3 list pages, 126 "Show more" pages and **2,705** pages with a spawn map.

**Link check:** 282,264 internal links, 1 broken — `items/65336` (40 links). The API answers 404 for this id, so the link is broken in today's explorer too. All 2,663 referenced icons exist.

## 2. Browser-side search

The search indexes are exactly the `data` rows of the list endpoints, in content-hashed files:

| Index | Rows | Raw | gzip | brotli |
|---|---|---|---|---|
| items | 8,771 | 1,205 KB | 117 KB | 80 KB |
| npcs | 4,354 | 491 KB | 53 KB | 40 KB |
| monsters | 2,519 | 288 KB | 33 KB | 25 KB |

An index is fetched lazily on the first query; the first page of each list is already in the HTML.

**Parity with the API.** In Node, **8,232** combinations of `q`/`type`/`grade`/`levelMin`/`levelMax`/`npcType`/`sort`/`offset`: **0 differences** in rows, order or `total`. In Chromium via Playwright:

- form submission, a shared URL loaded directly, pagination, Back and Forward all produce rows identical to the API;
- an invalid parameter shows the same error (the API answers 400);
- ordering in browsers with `tr-TR` and `ru-RU` locales is identical to the API;
- no hydration errors or warnings in the console.

**Speed (localhost, no network latency):**

| CPU throttling | First query incl. index load | Next queries | Full sort of 8,771 rows |
|---|---|---|---|
| ×1 | 33 ms | 20 ms | 8 ms |
| ×4 | 79 ms | 39 ms | 20 ms |
| ×6 | 121 ms | 42 ms | 29 ms |

The items index takes about 2.6 MB in memory (measured in Node).

**Requests per page view, local:**

| Page | Requests | Of which to `/api` |
|---|---|---|
| `items/57` | 19 | 0 |
| "Show more" | +1 static JSON | 0 |
| NPC page without islands | 5 | 0 |
| Quest | 3 | 0 |
| Items list | 47 (mostly lazy icons) | 0 |
| Searching the list | +1 index | 0 |

**The explorer makes no runtime requests to the API.**

## 3. Relationships without the runtime API

"Show more" reads a static JSON file with the full source list (154 files, 1.7 MB raw, about 218 KB gzip). Files are generated only for items with more than 25 drop or spoil sources. The spawn map uses WebP: 476 KB instead of a 4,512 KB PNG, loaded on a button click, with no API calls. Both were verified in the browser.

## 4. Single-domain deployment (option D)

One artifact was assembled:

- static: `/` (landing placeholder), `/docs`, `/explorer`, `/icons`;
- one function, `api/index.mjs`;
- data attached via `includeFiles`;
- `vercel.json` with 10 rules.

The official `vercel build` compiled it into 20 routes (limit: 2,048).

**Found and fixed thanks to `vercel build`:**

1. For a project without a framework, `api/[...path].mjs` is **not a catch-all**: it compiles to `^/api/([^/]+)$`, so `/api/interlude/items/57` would have returned 404. Fix: `api/index.mjs` plus a `/api/:path*` → `/api` rewrite, which compiles to `dest: /api?path=$1`.
2. After the rewrite, a bare `/api` arrives as `/api?path=` with an empty value. The adapter turned it into `/api/`, and Hono answered 308 back to `/api` — a redirect loop. Fixed in `poc/api/src/vercel.ts`.

**Confirmed by the compiled route table and the emulator built on it:**

- static files are served without a function; `cleanUrls` (19.5k overrides) and the `.html` → extensionless redirect work;
- `trailingSlash: false` answers 308 at the edge, including `/api/x/`;
- header rules apply before the filesystem phase;
- `includeFiles` attaches all 16 JSON files to the function;
- the global 404 page is served for everything except `/api`;
- host redirects from the legacy subdomains keep the path and query string;
- `/npcs/{canonical monster}` → `/monsters/{id}` is **one** regex rule (3,197 characters, limit 4,096; no missed ids and no false matches).

**API contract** through the compiled routes and rewrite matches Hono on all 63 cases. The one difference is the platform's default `Cache-Control` on 204 and 405 — the same as today's production.

| Hono vs. Next.js (origin) | Result |
|---|---|
| Bodies, statuses, errors, CORS, HEAD, OPTIONS, 405, 308 on trailing slash | identical |
| Unknown path (`/api/nope`, `/api`, `/api/interlude`) | JSON `{"error":"Not found","status":404}` with `no-store` instead of HTML — **approved change** |
| 308 response body | empty (status and `Location` match; on Vercel the edge performs this redirect) |

**Cold start of the Hono bundle** (local): import 4–5 ms CPU; first response including the 39 MB data load ≈ 205 ms CPU (137–156 ms wall); warm request 0.044 ms CPU; RSS 172 MB. For comparison, `next start` in Phase 0: 330 ms CPU to start + 230 ms for data; 0.3–0.5 ms per warm request.

**Docs under `/docs`:** Pagefind and the sitemap work. Two problems:

- 9 links in the MDX are root-relative (`/endpoints/`) and will break;
- with `build.format: 'file'`, Starlight's canonical URL gets a `.html` suffix.

Fix with relative links plus a `Head` component override, or use the `directory` format.

## 5. Hosting limits against the real artifact

| Provider | Static (21,210 files, 209 MB) | API (39 MB of JSON in memory) | Constraint |
|---|---|---|---|
| **Vercel Hobby** | yes | yes | Deployment Storage 10 GB: one deploy ≈ 0.25 GB → about 40 retained deployments. Needs a retention policy |
| Cloudflare Workers Static Assets, Free | yes, if split: the explorer (17,165) fits the 20,000-files-per-Worker limit, the whole site does not | no: 10 ms CPU per request, 1 s startup, 128 MB | fallback for static only |
| Cloudflare Pages, Free | mounts only on a hostname, not a path | no | — |
| GitHub Pages | 1 GB fits, but no custom headers or redirects | no | — |

## Risks and open questions

1. **No validation on real Vercel.** Not yet confirmed:
   - CDN caching per path;
   - which `request.url` the function receives after the rewrite (the adapter handles both);
   - `access-control-allow-origin` and `etag` on static files;
   - Deployment Storage use and the daily upload limit;
   - build time on the 2 vCPU build machine;
   - preview behaviour.
2. **Deployment Storage 10 GB** at ≈ 0.25 GB per deploy.
3. **Git builds or CLI `--prebuilt`.** With Git builds the function must be a source file in the repository (`api/index.ts`), or zero-config will not detect it. The fallback is the Build Output API, whose structure we now have from `vercel build`.
4. **The spawn map** pulls React onto 2,705 pages and adds 13 MB of props. In Phase 3 it should become JS-free: a `<details>` element with the markers in the HTML.
5. **The API cannot enumerate every detail id** (SA variants, aliases). The PoC derives them from relations and the `raw/*` lists. This is not a contract change; Phase 2 should decide where that logic lives.
6. **The Next.js module swaps and `resolveAsync`** are PoC-only. In Phase 3, pages are split into data loading and pure components, and islands are declared in `.astro` files.
7. **Astro version.** The PoC uses 6.3.1, like the docs. The current release is 7.x; upgrading together with the docs is a separate decision.

## Acceptance criteria

| Criterion | Status |
|---|---|
| Benchmark of ~1,000 representative pages, including the heaviest | ✅ |
| Full generation | ✅ 17,165 files in 14.1 s |
| Browser search, filtering, sorting, pagination validated | ✅ 8,232 queries + e2e, 0 differences |
| Search indexes and relationship artifacts measured | ✅ |
| Explorer has no runtime API requests | ✅ 0 requests in the scenarios tested |
| Build-time dogfooding through `app.request()`, no network | ✅ |
| Assembled static + Hono validated | ✅ locally (`vercel build` + emulator) / ❌ on Vercel |
| Routing, caching, static serving, limits | ✅ configuration / ❌ platform behaviour |
| API contract preserved | ✅ except the approved JSON 404 |

## To close Phase 1 completely

I need your decision on validating on real Vercel. Options:

- **(a)** `vercel login` and approval to create a temporary project with a preview deploy from `poc/deploy/out` (CLI `--prebuilt`). Risk: uploading ~21k files against the Hobby upload limit.
- **(b)** Approval to push the `poc/phase-1` branch and connect a temporary project with Git builds. This is closer to the production setup.

Validation checklist: contract probe against the preview; `x-vercel-cache` headers (MISS → HIT) for `/api/*` and static files; `request.url` inside the function. Host redirects cannot be tested on a preview URL; check them on the real domains at cutover.
