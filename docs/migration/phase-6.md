# Phase 6 — Cleanup

Status: **done (2026-12-09)** on branch `migration/phase-6`; production changes when it is merged. You deleted the `lineage2-api-explorer` and `lineage2-api-docs` Vercel projects and archived the `cuteshaun/lineage2-api-explorer` repository; everything else below was done and verified here. Firewall settings unchanged.

## Final configuration (verified 2026-12-09)

- **Vercel:** `lineage2-api` is the only project of the site (the team's other two, `tsapko-me` and `zhovtyi`, are unrelated). Repository root, preset Other with the commands from `vercel.json`, Node.js 24.x, production branch `main`; production is `irkskhd0b` (`4319e9d`). Domains: `l2api.dev`, `www.l2api.dev` (308 to the apex), `docs.l2api.dev` and `explorer.l2api.dev` (legacy redirects), `lineage2-api.vercel.app`. Recorded in [`docs/deployment.md`](../deployment.md).
- **Firewall:** unchanged since 2026-05-11 (version 3): one rule, rate limit on paths starting with `/api`, 60 requests per 10 s per IP.
- **Legacy redirects:** all 40 checked URLs on `docs.l2api.dev` and `explorer.l2api.dev` answer with one permanent redirect to their l2api.dev address (two for `/` and for monsters linked under `/npcs`, as planned), query strings kept, final pages 200 (404 where expected). `/explorer` still answers 307 to `/explorer/interlude`.

## Removed

| What | Why |
|---|---|
| `apps/explorer/vercel.json`, `apps/docs/vercel.json` | They only made the deleted projects skip builds |
| `.next` entries in `.gitignore` and `eslint.config.mjs` | Next.js is gone since Phase 4 |
| `tests/contract/local-next.json` | The Next.js origin baseline, used only for the Hono port |
| Comments that explained module boundaries by Next.js file tracing | The reason is gone; the boundaries stay (the API function ships only `data/generated`) |
| Branches `migration/phase-0`, `-2`, `-3`, `-4`, `-5` (remote and local) | Merged; the history is in `main` |

`tests/contract/production.json` was re-recorded from production. It differs from the Next.js-era recording in exactly the 20 approved lines: the JSON 404 for three unknown API paths and the icon cache header (`pnpm contract:diff`). Current production matches it with no differences.

Checked and kept: every dependency is still used (the Next.js packages left in Phase 4); the data-research scripts (`scripts/inspect-*.ts`, `scripts/audit/decode-itemname-dat.ts`, `scripts/audit/map-item-icons-grp.ts`) are not migration leftovers; comments saying behaviour is reproduced from Next.js explain the contract parity. The unmerged branches `ui-explorer` and `poc/phase-1` (and the local `backup/poc-phase-1-before-rewrite`) are not merged migration branches, so they stay until you decide; tag them before deleting to keep their history reachable.

## Verification

| Check | Result |
|---|---|
| `pnpm test` | 26 files, 150 tests pass |
| Typecheck, scripts typecheck, lint, OpenAPI drift gate, landing and explorer typechecks | pass (lint: the 9 existing warnings) |
| `pnpm build:site` | site check (113,955 links and assets, 14,520 sitemap URLs), function smoke test and lossless image check pass |
| Preview of this branch (`lineage2-50nnnxv3h`) | every page, 404, redirect, cache-header, sitemap and canonical check passes; API contract identical to production except the preview's `noindex` |
| Production (`l2api.dev`) | the same checks with production expectations pass; contract check: no differences; 40 legacy URLs pass |

## Resource consumption against the Phase 0 baseline

Whole account (Hobby has no per-project usage; the account also holds `tsapko-me` and `zhovtyi`), one `vercel billing usage` query per day:

| Per day | Nov 2–18 (Next.js) | Dec 5–8 (after Phase 5) |
|---|---:|---:|
| Active CPU | 0.138 h | 0.035 h (0.029–0.041) |
| CDN requests | about 34k | about 15.5k (4.6k–39k) |
| Function invocations | 3.6k–34k | about 630 (295–872) |

At the new pace a month needs about 1 of the 4 included CPU-hours and about 465k of the 1M CDN requests. Traffic itself varies from day to day, so part of the drop is traffic, but the explorer now uses no function CPU at all. The rolling 30 days (Nov 9 – Dec 9: 1.81 CPU-hours, 546k CDN requests) still contain the pre-migration days; the temporary 3× allowance ends on 2027-01-02, when those days have left the window.

Live 26-minute sample (`scripts/audit/vercel-usage-sample.mjs`):

| | Phase 0 (Dec 4, 01:55–02:21 UTC) | Now (Dec 9, 09:10–09:36 UTC) |
|---|---|---|
| Explorer | 5,733 ms CPU, 243 invocations | no functions |
| API | 1,650 ms, 10 invocations, cold starts about 0.7 s | 1,770 ms, 68 invocations (63 from these checks), 2 cold starts about 0.5 s each |

The burst from one client on Dec 4 (Phase 5 audit) did not last: 295–872 invocations a day since.

## Next

[Phase 7](./phase-7.md): the final technical SEO audit and the Google Search Console setup.
