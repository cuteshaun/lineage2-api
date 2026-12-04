# Phase 3 — Static Astro explorer

Status: **implemented and validated locally, not deployed.** Commits are on the local `migration/phase-3` branch; nothing was pushed. Production (`explorer.l2api.dev`) still runs the Next.js explorer from the `lineage2-api-explorer` repo. Domains, firewall and Vercel projects were not touched.

Measurements: Apple silicon, Node 22.16. The Vercel build machine is slower; its build time is measured on the first preview.

## What changed

The explorer in `apps/explorer` is now a fully static Astro 6.3.1 site with React 19 components, no Next.js. Every page is HTML generated at build time from the API app in-process (`app.request()` on `@l2api/api`): the same routing, validation, DTOs and JSON the public API serves, with no network and no call to the production API. In production the explorer runs **no functions and makes no API requests**.

| Path | Purpose |
|---|---|
| `src/pages/**` | Astro routes, one per old URL pattern; each loads its data and renders a view |
| `src/views/*.tsx` | The old Next.js page markup, moved with `git mv` and turned into synchronous React components rendered at build time |
| `src/components/explorer/*` | The existing components, with `next/*` removed (static `<a>`, `<img>`, a native `<details>` for the spawn map) |
| `src/islands/ListSearch.tsx` | The only client code on list pages: search, filters, sorting and pagination in the browser |
| `src/islands/SourceTable.tsx` | "Show more" for items with more than 25 drop or spoil sources |
| `src/lib/site.ts` | Which pages exist (including SA weapon variants and merged alias ids), canonical URL mapping, static JSON artifacts |
| `src/lib/list-search.ts` | What a list URL shows; shared validation and query from `@l2api/core/query` |
| `scripts/check-dist.mjs` | Runs after every build: links, canonicals, titles, descriptions, empty sections |
| `scripts/vercel-config.ts` → `vercel.json` | Generated hosting rules (redirects, cache headers) |

### One API-side change (no contract change)

The list endpoints' parameter validation (pagination, `type`, `grade`, `npcType`, level range, `sort`) moved from `apps/api/src/responses.ts` and five route handlers into `@l2api/core/query` (`parseItemListParams`, `parseNpcListParams`). The API and the explorer now run the same code, so the explorer shows the API's exact 400 messages for a hand-edited URL. The contract probe confirms that responses did not change (see Tests).

## Pages and URLs

| URL | Before (Next.js, ISR/dynamic) | Now |
|---|---|---|
| `/` | 307 → `/interlude` | the same (`vercel.json`) |
| `/interlude`, catalogs (quests, classes, armor sets, locations, hennas) | ISR | static |
| `/interlude/items/{id}` | ISR | static: 9,198 pages (8,771 items + 427 SA variants) |
| `/interlude/monsters/{id}` | ISR | static: 2,519 pages + 631 alias redirect stubs |
| `/interlude/npcs/{id}` | ISR, monsters too | static: 1,835 non-monster NPCs + 2,118 alias stubs; `/npcs/{monster id}` → 308 `/monsters/{id}` (one generated regex rule, 3,179 characters) |
| `/interlude/npcs/{id}/shop` | ISR for any id | static for the 264 NPCs that sell or exchange something |
| `/interlude/quests/{id}`, `/classes/{id}` | ISR | static: 329 and 89 pages |
| `/interlude/hennas?symbolId=N`, `?classId=N` | dynamic | static `/hennas/{N}` (180) and `/hennas/class/{N}` (89); the old URLs redirect in the browser |
| `/interlude/items?…`, `/npcs?…`, `/monsters?…` | dynamic, one API call per view | static page, then search in the browser; same URL parameters |
| `/api/*` (the explorer's old API copy) | functions | 308 → `https://l2api.dev/api/*` |

Totals: 14,513 pages and 2,750 redirect stubs (17,263 HTML files); 21,434 files and 257 MB with the 4,002 icons. HTML: median 9 KB, p95 33 KB, largest 447 KB (`/classes/16`).

All internal links point at canonical URLs: monsters under `/monsters`, alias ids replaced by their canonical entity. The checker verifies all 383,441 internal links in the build: every link resolves to a page and none points at a redirect stub. The one exception is item 65336, which two shops' exchanges reference and the API itself answers with 404; production has the same dead link.

Not carried over: `/npcs/{id}/shop` for an NPC without a shop. It used to render "This NPC has no shop data on file". Nothing ever linked to these URLs; they now return 404.

## Search and "Show more" without the API

- **List pages.** The first page (default order) is static HTML. Any query (`q`, filters, `sort`, `offset`) loads a content-hashed search index once: exactly the list endpoint's rows, gzip 120 KB for items, 55 KB for NPCs, 34 KB for monsters. The island then runs the API's own validation and query. The URL stays the state: links are shareable, and back and forward work.
- **"Show more".** Items with more than 25 sources (154 lists) ship the first 25 in the HTML. The first click loads the full list from a static, content-hashed JSON file; each click reveals 25 more, as before.
- **JavaScript.** Detail and catalog pages ship **no JavaScript**. List pages and the 154 long-list item pages load React (58 KB gzip) plus a 1–3 KB island.

## SEO

- Unique `<title>` on every page (checked at build time). Names shared by several pages get a disambiguator: `(#id)` for items and quests, the level for servitor NPCs, the stat label for henna symbols.
- A data-based meta description, a self-referencing canonical on `https://explorer.l2api.dev`, and Open Graph tags with the landing's `og-image.jpg` on every page.
- `robots.txt` in production: `Allow: /`, plus `Disallow` for `/api/`, `/search/`, `/data/` and `/*?`. Previews: `Disallow: /`.
- `sitemap.xml` is built (14,512 canonical URLs) but **not referenced** in `robots.txt`: per the approved plan it is published on the final URLs in Phase 5. Publishing it on the subdomain earlier is a one-line change.

## Caching (`vercel.json`)

| Path | Cache-Control |
|---|---|
| `/_astro/*`, `/search/*`, `/data/*` (content-hashed) | `public, max-age=31536000, immutable` |
| `/icons/*` (stable names) | `public, max-age=86400, stale-while-revalidate=604800`, as before, never `immutable` |
| HTML | Vercel default (revalidated; served from the CDN) |

## Tests and results

| Check | Result |
|---|---|
| Explorer build (`pnpm build:explorer`) | 15.5 s, 1.15 GB peak RSS; dist checks OK |
| Root `pnpm test` | 24 files, 135/135 (5 new tests in 2 files) |
| `tests/explorer-search.test.ts` | 33 list URLs: the browser computation returns the same rows, totals and 400 messages as the API |
| `tests/explorer-vercel-config.test.ts` | committed `vercel.json` is current; the redirect rule matches every monster id and no id with an NPC page |
| Typecheck / lint | root OK; explorer `astro sync && tsc` OK; lint 0 errors (9 warnings, as before) |
| Contract probe, 63 cases | no differences against `local-hono.json` (Hono) and `local-next.json` (Next.js production build) |
| Next.js build (serves `l2api.dev`) | OK |
| Content parity with production | visible text of the main column identical on 38 page pairs (all page types, list queries, henna views) |
| Visual parity | 11 pages pixel-identical to production below the header, same page heights |
| Browser checks (Playwright) | search, filters, pagination, back/forward, error URLs, "Show more", map toggle, legacy henna and alias redirects work; no console errors or hydration warnings |

Two visible differences from production, both intentional:

1. **The header highlights the current section** (for example "Monsters" in bold). `ChronicleNav` always supported this, but the Next.js layout never passed the section. Reverting is a one-line change.
2. **The overview page no longer nests a `<p>` inside a `<p>`.** That invalid HTML caused React hydration error #418 on every production page view. The page now renders as production looks.

## Deploying (needs your approval)

Recommended path, using the existing `lineage2-api-explorer` Vercel project:

1. Settings → Git: connect `cuteshaun/lineage2-api` instead of the old repo. Settings → Build: Root Directory `apps/explorer` (keep "Include files outside the root directory" on). Commands and output come from `apps/explorer/vercel.json`.
2. Push `migration/phase-3`. The project builds a preview of the static explorer; I validate it with the bypass secret: redirects, headers, robots, build time, deployment size, and a parity run against production.
3. Merging the PR deploys production. Rollback: Instant Rollback to the last Next.js deployment, which takes seconds.

After the switch the explorer's function usage (72% of the account's CPU in the Phase 0 sample) drops to zero. CDN requests remain, but fewer per page view, because the Next.js scripts are gone (cold load, measured locally against production):

| Page | Production | Static |
|---|---|---|
| `monsters/20034` | 15 requests (9 JS) | 4 (0 JS) |
| `items/57` | 25 (9 JS) | 18 (4 JS) |
| `items` list | 59 (9 JS) | 52 (4 JS) |
| `quests/214` | 50 (8 JS) | 40 (0 JS) |

Most of what remains is game icons.

The firewall draft "Log junk paths" on the explorer project allows `_next/` but not `_astro/`, `search/` or `data/`. In log mode this is harmless; **before switching it to deny, these paths must be added**, or the site loses its CSS.

## Open items

- Deployment size is about 257 MB per deployment. Check Deployment Storage after the first preview; consider a retention policy for previews.
- `@astrojs/check` (type-checking `.astro` frontmatter) is not wired up, to avoid a new dependency; the logic lives in `.ts`/`.tsx`, which `tsc` checks.
- The old `lineage2-api-explorer` repo and Vercel deployments stay as they are until Phase 6.
