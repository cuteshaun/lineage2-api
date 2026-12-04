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

Production headers are consistent with these commits: the explorer serves `x-nextjs-prerender` on its ISR routes, which matches `b41cf33`.

## Production usage baseline (2026-12-04)

Source: Vercel CLI, read-only (`vercel billing usage`, `vercel metrics`). Hobby limits are account-wide, so they cover all five projects: `lineage2-api`, `lineage2-api-explorer`, `lineage2-api-docs`, `tsapko-me` and `zhovtyi`.

**Rolling 30 days (Nov 4 → Dec 4), whole account:**

| Metric | Used | Normal Hobby allowance | Share of normal allowance |
|---|---|---|---|
| Active CPU | 2.25 h | 4 h | 56% |
| CDN Requests | 576,606 | 1,000,000 | 58% |
| Function Invocations | 220,355 | 1,000,000 | 22% |
| Fast Origin Transfer | 1.31 GB | 10 GB | 13% |
| Fast Data Transfer | 2.27 GB | 100 GB | 2.3% |
| Provisioned Memory | 7.7 GB-h | 360 GB-h | 2.1% |

The account currently has a **temporary 3× limit increase** (12 CPU-h, 3M CDN requests and so on) that **expires on 2027-01-02**.

**Daily series.** Hobby blocks `--breakdown`, so this was rebuilt with one query per day:

- Nov 2–18: 0.07–0.28 CPU-h per day (average 0.138), 6.7k–88k CDN requests (average about 34k), 3.6k–34k invocations.
- Nov 19 – Dec 2: zero on every metric for 14 days. The account was blocked.
- Dec 3: traffic resumed.

At the Nov 2–18 pace, 30 days come to about 4.1 CPU-h and about 1.0M CDN requests — both above the normal Hobby allowances. CDN requests are a limiting factor too, not only CPU.

**Live function sample** (`scripts/audit/vercel-usage-sample.mjs`, 26 minutes, 2026-12-04 01:55–02:21 UTC). On Hobby, function metrics only reach back 30 minutes, and request metrics are not available at all without Observability Plus.

| Project | CPU | Invocations | Notes |
|---|---|---|---|
| `lineage2-api-explorer` | 5,733 ms (72%) | 243 | 140 invocations (58%) have user agent `node`: the explorer calling its own `/api` copy |
| `lineage2-api` | 1,650 ms (21%) | 10 | 2 cold starts = 1,410 ms, about 0.7 s each |
| `zhovtyi` | 620 ms (8%) | 1 | one cold server render (`/_render`) |

Per explorer page generation: an NPC page costs about 144 ms of CPU (1 render + 4 loop-back API calls) and an item page about 86 ms (1 + 3). The four list pages ran on every request (about 10 ms each). Each instance initialization (`prewarmed`) cost about 530 ms.

What this means:

1. After 2027-01-02 the account returns to 4 CPU-h and 1M CDN requests. At the current pace it would be blocked again within a month, so Phase 0 should ship now, and the static explorer (Phase 3) should ideally be live before the increase expires.
2. The explorer is the main CPU consumer, and the loop-back pattern is confirmed in production.
3. API CPU is dominated by cold starts, which supports Hono plus lazy data loading (Phase 4).
4. A real third-party client (`L2TOP.BEST CraftSpoil/1.21.3`) calls the API, so contract stability matters.

To measure Phase 0: rerun the sampler a few times after the deploy, and compare daily totals with `vercel billing usage --since <day> --until <day>`.

## Changes

### API (`LineageAPI`, commit `4e77a2b`)

| File | Change |
|---|---|
| `scripts/audit/contract-cases.ts` | 63 HTTP cases: every route family, error classes, HEAD/OPTIONS/POST/DELETE, trailing slash, unknown paths, icon URLs |
| `scripts/audit/contract-probe.ts` | `pnpm contract:record`, `contract:check`, `contract:diff`. Records status, allow-listed headers, ETag presence, body SHA-256 and a summary. At most 4 requests/s, below the WAF limit |
| `tests/contract/production.json` | client-visible baseline of `l2api.dev` before the change |
| `tests/contract/local-next.json` | origin baseline: the production build of Next.js run locally; the reference for the Hono port |
| `src/app/robots.ts` | production now adds `Disallow: /api/` |
| `next.config.ts` | `/icons/*` → `Cache-Control: public, max-age=86400, stale-while-revalidate=604800` |
| `package.json` | three `contract:*` scripts |

### Explorer (`lineage2-api-explorer`, commit `416342e`)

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
| Vercel metrics baseline | ✅ account totals, daily series and a live per-project sample (see "Production usage baseline") |
| Changes live in production | ⏸ waiting for your approval to push and deploy |

## What is still missing

The Vercel CLI is now logged in, and the baseline above comes from it. Gaps that remain:

1. **Per-project usage over 30 days.** On Hobby, `vercel billing usage --group-by` is blocked, and `vercel metrics` keeps function data for 30 minutes only (request metrics need Observability Plus). The live sample is the per-project view we have; repeat it to firm it up.
2. **CDN request breakdown** (cache status, bots, prefetches per project): not available on Hobby without Observability Plus.
3. **Firewall → Overview** in the dashboard: bot share and rate-limit hits.
4. **Search Console**, if set up: indexed pages for `l2api.dev`, `docs.` and `explorer.`.

## Rolling out Phase 0 (after your approval)

1. Push both `migration/phase-0` branches and deploy previews.
2. Explorer preview: `/robots.txt` → 200; pages make no `.rsc` requests; `/icons/*` has the new `Cache-Control`.
3. API preview: `pnpm contract:check --base <preview-url> --golden tests/contract/production.json`. The only expected difference is `Cache-Control` on `icons.png`.
4. Merge to `main` → production. Rollback: revert the commit; firewall rules can be switched off instantly.

## Environment finding

`pnpm` on this machine is an x86_64 binary (`~/Library/pnpm/pnpm`) running under Rosetta. As a result `pnpm install` installs the x64 build of esbuild, after which `tsx` and `vitest` fail on arm64 Node. I restored the arm64 binary by running the same `pnpm@10.11.0` under arm64 Node (`npx pnpm@10.11.0 install --frozen-lockfile`); the lockfile did not change. Recommendation: install the arm64 build of pnpm (for example via corepack).
