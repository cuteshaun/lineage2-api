# Phase 0 — Baseline and emergency fixes

Status: **implemented locally, not deployed.** Commits are on local `migration/phase-0` branches in both repositories; nothing was pushed. Production, domains and firewall settings were not touched.

## Starting point

| | LineageAPI | lineage2-api-explorer |
|---|---|---|
| Branch / commit | `main` = `origin/main` @ `3df5853` | `main` = `origin/main` @ `b41cf33` |
| Uncommitted changes | none (3 old stashes left untouched) | none |
| Tests | 21 files, 121/121 | 21 files, 108/108 |
| `tsc --noEmit` | clean (including `typecheck:scripts`) | clean |
| ESLint | 0 errors, 9 warnings | 0 errors, 14 warnings |
| `next build` (local) | 19.0 s, 725 MB peak RSS | 19.8 s, 802 MB peak RSS (measured on the Phase 0 build) |

Production headers are consistent with these commits: the explorer serves `x-nextjs-prerender` on its ISR routes, which matches `b41cf33`. I have no Vercel access; the data needed is listed under "Blockers".

## Changes

### API (`LineageAPI`, commit `949e8f8`)

| File | Change |
|---|---|
| `scripts/audit/contract-cases.ts` | 63 HTTP cases: every route family, error classes, HEAD/OPTIONS/POST/DELETE, trailing slash, unknown paths, icon URLs |
| `scripts/audit/contract-probe.ts` | `pnpm contract:record`, `contract:check`, `contract:diff`. Records status, allow-listed headers, ETag presence, body SHA-256 and a summary. At most 4 requests/s, below the WAF limit |
| `tests/contract/production.json` | client-visible baseline of `l2api.dev` before the change |
| `tests/contract/local-next.json` | origin baseline: the production build of Next.js run locally; the reference for the Hono port |
| `src/app/robots.ts` | production now adds `Disallow: /api/` |
| `next.config.ts` | `/icons/*` → `Cache-Control: public, max-age=86400, stale-while-revalidate=604800` |
| `package.json` | three `contract:*` scripts |

### Explorer (`lineage2-api-explorer`, commit `2dd8869`)

| File | Change |
|---|---|
| `src/components/Link.tsx` (new) | wraps `next/link` with `prefetch={false}` by default |
| 20 pages and components | import `Link` from `@/components/Link` |
| `eslint.config.mjs` | `no-restricted-imports` forbids importing `next/link` directly (verified to fire) |
| `src/app/robots.ts` (new) | production: `Allow: /`, `Allow: /_next/`, `Disallow: /api/`, `Disallow: /*?`; previews: `Disallow: /`; no sitemap yet |
| `next.config.ts` | `/icons/*` → the same `Cache-Control` as the API |

## Decisions

1. **Two contract baselines.** `production.json` records what clients see; `local-next.json` records origin behaviour. Comparing them shows what Vercel changes on its own:
   - strips `s-maxage` and `stale-while-revalidate` from `Cache-Control` (clients see `public, max-age=300`);
   - drops `vary` from route-handler responses;
   - adds `public, max-age=0, must-revalidate` to responses without `Cache-Control` (204, 405, 308);
   - adds `etag` and `access-control-allow-origin: *` to static files.

   All 38 successful JSON bodies and all error bodies are **byte-identical** between origin and production.
2. **Icons are not `immutable`.** Their URLs carry no hash, so they get one day in the browser plus a week of `stale-while-revalidate`. This removes the revalidation request on every view (previously `max-age=0, must-revalidate`) while a changed icon still propagates within a day.
3. **The explorer keeps crawlers off query-string URLs.** These are lists, search, pagination, `?symbolId` and `?classId` views: rendered per request and already `noindex`. The cost: until the sitemap ships (Phase 5), deep pages are discovered only through links from other pages.
4. **Only these three Next.js fixes were made.** Full SSG, static list shells, `generateMetadata`, a sitemap and an in-process dispatcher were skipped: they become redundant once the explorer moves to Astro.

## Tests and results

| Check | Result |
|---|---|
| API: `pnpm test` / `typecheck` / `typecheck:scripts` / `lint` | 121/121 · OK · OK · 0 errors (9 warnings, as in the baseline) |
| API: contract probe against the changed build | the only difference from the previous build is `Cache-Control` on `/icons/*` |
| API: local `/robots.txt` | contains `Disallow: /api/` |
| Explorer: `pnpm test` / `typecheck` / `lint` | 108/108 · OK · 0 errors (14 warnings, as in the baseline) |
| Explorer: `/robots.txt` | 200 `text/plain`. Before, the path fell into `[chronicle]` and rendered an ISR 404 |
| Explorer: client-side navigation on click | works: one RSC request per navigation |

### Measured effect of disabling prefetch

Both explorer production builds (before and after) were run locally on a cold deployment with an empty ISR cache. A proxy counted server requests; the browser was Chromium driven by Playwright: open the page, scroll to the bottom, wait 4 s.

| Scenario | Before: RSC prefetch | Before: loop-back API | After: RSC prefetch | After: API |
|---|---|---|---|---|
| `items/57` (138 links) | 236 | 192 | 0 | 3 |
| quests catalog (~630 links) | 940 | 1,123 | 0 | 1 |
| `monsters/20034` | 62 | 21 | 0 | 3 |
| items list | 171 | 153 | 0 | 3 |

Caveat: this is a cold deployment. On Vercel, ISR pages that were already generated are served from cache, so a warm deployment benefits less. After every deploy, and for crawlers, the cold numbers apply.

## Firewall recommendations (prepared, **not applied**)

Vercel's Hobby documentation allows 3 custom rules per project, one of which can be a rate limit. Requests the firewall mitigates do not count as CDN Requests. `docs/deployment.md` records "one rule" — please check against the dashboard.

| Project | Rule | Mode | Why |
|---|---|---|---|
| explorer | Custom: path does **not** match `^/($\|interlude(/.*)?$\|icons/\|_next/\|fonts/\|favicon\.ico$\|robots\.txt$\|api/)` → Deny | Log for 48 h, then Deny | `/wp-login.php` and similar paths currently run a function through `[chronicle]`. Keep `/api/` open: until Phase 3 the explorer's own functions call it |
| explorer | Rate limit: path starts with `/interlude` → 60 requests / 10 s per IP | Log, then Deny | far above normal human browsing; caps aggressive crawlers |
| explorer | AI Bots managed ruleset | Log | blocking is your decision |
| explorer | Bot Protection | **off** until Phase 3 | could challenge the explorer functions' own loop-back requests |
| api | existing `/api/*` rate limit, 60 / 10 s | unchanged | the only rate-limit slot |
| api | Bot Protection / challenges on `/api/*` | **do not enable** | breaks non-browser API clients |
| api | AI Bots managed ruleset | Log | `robots.txt` already keeps well-behaved crawlers off `/api/` |

## Acceptance criteria

| Criterion | Status |
|---|---|
| Test baseline recorded | ✅ |
| Contract probe implemented, baselines recorded | ✅ (63 cases, production + origin) |
| Prefetch disabled and guarded by ESLint | ✅ |
| `robots.txt`: API `Disallow: /api/`; explorer has its own file | ✅ |
| Static asset caching improved without `immutable` on mutable URLs | ✅ |
| Existing tests pass | ✅ |
| Firewall recommendations prepared | ✅ (not applied — needs your decision) |
| Vercel metrics baseline | ❌ no access (see below) |
| Changes live in production | ⏸ waiting for your approval to push and deploy |

## Blockers: what I need from you

I have no access to the Vercel dashboard or CLI (the CLI is not installed or logged in). For the baseline I need:

1. **Usage** for the current and previous period, per project: Fluid Active CPU, Function Invocations, Provisioned Memory, CDN (Edge) Requests, Fast Data Transfer, Fast Origin Transfer, ISR Reads/Writes. A screenshot or CSV export is fine.
2. **Observability → Functions** per project for 7 and 30 days: top routes by Active CPU and by invocations.
3. **Observability → CDN Requests:** HIT / MISS / STALE / PRERENDER split for `/api/*` and for explorer pages.
4. **Firewall → Overview:** bot share, top user agents, rate-limit hits.
5. **Project settings** for each project: Production Branch, Root Directory, Framework, Fluid compute (on/off), function region, Node version, Deployment Protection, environment variable **names**; whether `EXPLORER_API_BASE_URL` is set, and to which host.
6. Production deployments per month; whether the account was paused, and when the 30-day window resets.
7. Search Console, if set up: indexed pages for `l2api.dev`, `docs.` and `explorer.`.

## Rolling out Phase 0 (after your approval)

1. Push both `migration/phase-0` branches and deploy previews.
2. Explorer preview: `/robots.txt` → 200; pages make no `.rsc` requests; `/icons/*` has the new `Cache-Control`.
3. API preview: `pnpm contract:check --base <preview-url> --golden tests/contract/production.json`. The only expected difference is `Cache-Control` on `icons.png`.
4. Merge to `main` → production. Rollback: revert the commit; firewall rules can be switched off instantly.

## Environment finding

`pnpm` on this machine is an x86_64 binary (`~/Library/pnpm/pnpm`) running under Rosetta. As a result `pnpm install` installs the x64 build of esbuild, after which `tsx` and `vitest` fail on arm64 Node. I restored the arm64 binary by running the same `pnpm@10.11.0` under arm64 Node (`npx pnpm@10.11.0 install --frozen-lockfile`); the lockfile did not change. Recommendation: install the arm64 build of pnpm (for example via corepack).
