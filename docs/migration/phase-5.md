# Phase 5 — One domain: l2api.dev/docs and l2api.dev/explorer

Status: **in production since 2026-12-04.** Merged as PR #5 (`4319e9d`) and deployed as `irkskhd0b`; `docs.l2api.dev` and `explorer.l2api.dev` moved to the `lineage2-api` project at 11:20 UTC and now redirect. Firewall settings unchanged. Validated on a preview (`lineage2-5bqflnvvx`) first, then in production; see [Cutover](#cutover).

## What changed

One deployment of the `lineage2-api` project serves all four apps:

| URL | App | Built from |
|---|---|---|
| `/`, `/about` | landing | `apps/web`, design unchanged (only link targets) |
| `/api/*` | API, one function | `apps/api`, unchanged |
| `/docs/*` | docs | `apps/docs`, Astro `base: "/docs"` |
| `/explorer/{chronicle}/*` | explorer | `apps/explorer`, Astro `base: "/explorer"`, still fully static |
| `/icons/*` | game icons | `public/icons`, one copy (the explorer no longer ships its own 4,002) |

- `pnpm build:site` builds the four apps; `scripts/build-site.mjs` assembles them (Build Output API) and `scripts/check-site.mjs` checks the result: every link and asset on every page, canonical URLs, each app's 404 page, every sitemap URL. API URLs the pages link to must answer 200 in the function smoke test. The build fails otherwise; CI runs it in one job.
- **404 pages.** The first commit fixes the Phase 4 regression (below). Each app answers unknown paths under it with its own 404 page and status 404; unknown `/api` paths keep the JSON 404.
- **Explorer routing** (the `/explorer` → `/explorer/interlude` redirect, monsters linked under `/npcs`, cache headers) moved from the explorer's own `vercel.json` to the generated `apps/explorer/routes.json` (`pnpm --filter @l2api/explorer gen:routes`), which the build mounts under `/explorer`. Chronicle-aware URLs are unchanged below the prefix.
- **Docs URLs** lose their trailing slash: `/endpoints/` → `/docs/endpoints`. Starlight keeps the default directory output; with `build.format: "file"` it writes every link with `.html`. Links inside MDX content now carry the `/docs` prefix (Starlight does not add the base to them).
- **Internal navigation** stays on l2api.dev: landing → `/docs`, `/explorer/interlude`, `/api/interlude/items/235`; explorer header → `/`, `/docs`. No page links to the subdomains any more (checked by the build).
- **SEO.** One `robots.txt` for the domain: it keeps crawlers out of `/api/`, the explorer's JSON artifacts and its query-string list views, and lists three sitemaps: `/sitemap.xml`, `/docs/sitemap-index.xml` (Starlight) and `/explorer/sitemap.xml` (14,512 URLs, published now that the pages are static at their final URLs). Every canonical URL is on l2api.dev and points at the page itself. The docs favicon was a missing `/favicon.svg`; it is now `l2api.dev/favicon.ico`.
- **Retired projects.** `apps/explorer/vercel.json` and `apps/docs/vercel.json` now only set `"ignoreCommand": "exit 0"`, so the `lineage2-api-explorer` and `lineage2-api-docs` projects skip every build ("Canceled"). They served the subdomains until the cutover; since then they have no custom domain. Phase 6 deletes them.

## Subdomain redirects

| Old | New (308, one hop, query string kept) |
|---|---|
| `docs.l2api.dev/` | `l2api.dev/docs` |
| `docs.l2api.dev/endpoints/` | `l2api.dev/docs/endpoints` |
| `explorer.l2api.dev/` | `l2api.dev/explorer` (then 307 to `/explorer/interlude`) |
| `explorer.l2api.dev/interlude/items/57` | `l2api.dev/explorer/interlude/items/57` |
| `explorer.l2api.dev/api/*` | `l2api.dev/api/*` (the old Next.js explorer answered for the API) |
| `explorer.l2api.dev/icons/*` | `l2api.dev/icons/*` |

The rules match on the request host and come first in `config.json`. A preview cannot answer for those hosts, so they are covered by `tests/site-routes.test.ts`; they took effect when the domains moved and were checked live then (below). Keep them indefinitely.

## The Phase 4 404 regression

After the Phase 4 deployment, unknown paths on l2api.dev returned Vercel's plain-text `NOT_FOUND` instead of the 404 page. The build had given `404.html` a clean URL (`/404`), so it no longer existed under its file name. Vercel's own not-found route for static output looks for `/404.html` (its builder uses `/404` only when `vercel.json` sets `cleanUrls`) and evidently ran before ours, so neither found the page.

Fix: 404 pages keep their file names, and a route after the filesystem check serves each app's page with status 404, as Astro's Vercel adapter does. Only an app's root `404.html` counts as a 404 page: the explorer has item 404 and quest 404, which keep their clean URLs (the site check caught that). On the preview, `/nope`, `/404` and a missing icon return the landing 404 page with status 404 again, as on the Next.js landing.

## Validation

On the preview (built by Vercel from the pushed branch, checked with the automation bypass secret):

| Check | Result |
|---|---|
| Pages: landing, about, docs, explorer overview, list and detail pages (item 404 and quest 404 included) | 200 with the right titles |
| Unknown paths under `/`, `/docs`, `/explorer` | 404 with each app's own page; `/api/nope` JSON 404 with `no-store` |
| Redirects: trailing slash, `.html`, `/docs/index`, `/explorer`, monster under `/npcs` | one 308 (307 for `/explorer`), query string kept |
| Cache headers | hashed assets of all three apps and the explorer's search indexes `immutable`; icons one day plus stale-while-revalidate |
| `robots.txt`, `X-Robots-Tag` | preview versions (`Disallow: /`, `noindex`) |
| Sitemaps | all four served; 14,520 URLs, every one a page |
| Canonicals and cross-app links | on l2api.dev; no link to the subdomains |
| API contract against `production.json` (the Next.js production) | identical except the preview's `noindex`, the approved JSON 404 for unknown API paths, and the icon cache header; the missing-icon case is back to the HTML 404 page |
| Landing HTML against production | differs only in the three link targets (and Vercel's preview toolbar script) |
| Explorer in a browser (local copy of the same build) | search, typed queries, pagination and "Show more" work; 101 requests, **none to the API**, no other host, no console errors |

Locally: 26 test files, 150 tests; typecheck, lint (no new warnings), OpenAPI drift gate, landing and explorer typechecks pass.

## Measurements

| | Local (Apple silicon, Node 22.16) | Vercel preview build (2 vCPU) |
|---|---|---|
| `pnpm build:site` | 25 s, 1.2 GB peak memory | 2 min (explorer 55 s) |
| Assembly and checks | 5 s | |
| Static output | 21,539 files, 217.9 MB | same |
| Function | 39.1 MB | same |
| Routes | 24, plus 17,270 clean-URL overrides | |
| Checked | 113,955 links and assets, 14,520 sitemap URLs, 10 linked API URLs | same |

## Cutover

1. **Merge (PR #5).** `lineage2-api` deployed `irkskhd0b` (build 1 min on Vercel; the site check and the function smoke test passed in the build). The two old projects canceled their production builds. Checked on l2api.dev:
   - every preview check above, with production expectations: production `robots.txt` with the three sitemaps, no `noindex`;
   - contract check against `production.json`: 20 differences, all expected (the approved JSON 404 for three unknown API paths, the icon cache header);
   - the explorer in a browser: search, typed queries, pagination, "Show more" and the header links work; 116 requests, all to l2api.dev, **none to the API**, no console errors.
2. **Domains (11:19:50 and 11:20:08 UTC).** Moved to `lineage2-api` with the Vercel API (`POST /v1/projects/{old project}/domains/{domain}/move`). Each was verified at once and served by the production deployment when checked seconds later; DNS did not change. Checked live right after each move, following every redirect to the final response:
   - `docs.l2api.dev`, 14 URLs: every page with and without its trailing slash, a query string, both sitemaps, Pagefind, an unknown page, `robots.txt`, plain `http://`. One 308 to the new address (plus Vercel's HTTPS redirect for `http://`), then 200; 404 for the unknown page and `robots.txt`.
   - `explorer.l2api.dev`, 26 URLs: the overview, lists, item, monster, NPC, shop, quest, class and henna pages, item 404, list query strings, the old `?symbolId=` henna URL, the old API path with query strings, icons, search and "Show more" JSON, the sitemap, the favicon, an unknown page, `robots.txt`. One 308, then 200 (404 where expected). `/` and a monster linked under `/npcs` take a second, planned redirect.
   - In a browser: an old filtered list URL lands on its new address with the filter applied; old docs URLs render with their styles and sidebar.
   - Afterwards, production checks and the contract check unchanged.
3. **Search Console** (manual): submit `l2api.dev/docs/sitemap-index.xml` and `l2api.dev/explorer/sitemap.xml`, then watch coverage of the old URLs. Change of Address does not apply (the new addresses are paths, not a domain).

Rollback, if ever needed: move the two domains back to `lineage2-api-docs` and `lineage2-api-explorer` with the same API (their deployments are untouched until Phase 6), then roll `lineage2-api` back to `ojv0xze8j` (Phase 4).

## Open items

- Phase 6 cleanup: [audit](./phase-6.md).
- A missing icon's 404 page carries the icon cache header (one day). Harmless while icons only change with a deploy.
