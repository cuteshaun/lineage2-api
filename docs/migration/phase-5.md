# Phase 5 — One domain: l2api.dev/docs and l2api.dev/explorer

Status: **implemented and validated on a Vercel preview, not merged.** Branch `migration/phase-5`, preview deployment `lineage2-5bqflnvvx`. Production domains, Vercel projects and firewall settings are unchanged. The cutover below needs your approval.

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
- **Retired projects.** `apps/explorer/vercel.json` and `apps/docs/vercel.json` now only set `"ignoreCommand": "exit 0"`, so the `lineage2-api-explorer` and `lineage2-api-docs` projects skip every build ("Canceled" on this push). Their current production deployments keep serving the subdomains until the cutover, and nothing from this branch can reach them.

## Subdomain redirects

| Old | New (308, one hop, query string kept) |
|---|---|
| `docs.l2api.dev/` | `l2api.dev/docs` |
| `docs.l2api.dev/endpoints/` | `l2api.dev/docs/endpoints` |
| `explorer.l2api.dev/` | `l2api.dev/explorer` (then 307 to `/explorer/interlude`) |
| `explorer.l2api.dev/interlude/items/57` | `l2api.dev/explorer/interlude/items/57` |
| `explorer.l2api.dev/api/*` | `l2api.dev/api/*` (the old Next.js explorer answered for the API) |
| `explorer.l2api.dev/icons/*` | `l2api.dev/icons/*` |

The rules match on the request host and come first in `config.json`. They do nothing until the two domains are added to the `lineage2-api` project. A preview cannot answer for those hosts, so they are covered by `tests/site-routes.test.ts` and checked live right after the domain move. Keep them indefinitely.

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

## Cutover (needs your approval)

1. **Merge the PR.** `lineage2-api` deploys the combined site to l2api.dev; `/docs` and `/explorer` go live there. The subdomains keep their current deployments (their projects skip the build). Check production: `pnpm contract:check --base https://l2api.dev --golden tests/contract/production.json` (expected differences as on the preview, without `noindex`), pages, 404s, redirects, production `robots.txt`.
2. **Move the domains.** In Vercel, add `docs.l2api.dev` and `explorer.l2api.dev` to the `lineage2-api` project; Vercel moves each from its old project. DNS does not change. Check that old URLs answer with one 308 to their new address.
3. **Search Console:** submit `l2api.dev/docs/sitemap-index.xml` and `l2api.dev/explorer/sitemap.xml`, then watch coverage of the old URLs. Change of Address does not apply (the new addresses are paths, not a domain).

Rollback: step 1, Instant Rollback of `lineage2-api` to `ojv0xze8j` (the Phase 4 deployment); step 2, move the domains back to their old projects, whose deployments are untouched.

## Open items

- Phase 6: delete the `lineage2-api-explorer` and `lineage2-api-docs` projects and the two `ignoreCommand` files, archive the old explorer repository, re-record `tests/contract/production.json` from the new production.
- A missing icon's 404 page carries the icon cache header (one day). Harmless while icons only change with a deploy.
