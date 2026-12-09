# Deployment record

The landing page, the API, the docs (`/docs`) and the explorer
(`/explorer`) are live in production on Vercel as one deployment of
the `lineage2-api` project; `docs.l2api.dev` and `explorer.l2api.dev`
redirect to them (`docs/migration/phase-5.md`). This file is the
written record of the project configuration, the platform-level
protections and the operational invariants every deploy must keep.

## Vercel project

`lineage2-api` is the only Vercel project of the site (verified
2026-12-09):

| Setting | Value |
|---|---|
| Git | `cuteshaun/lineage2-api`; production branch `main`, every other branch gets a preview |
| Root Directory | the repository root |
| Framework preset | Other; `vercel.json` sets the install (`pnpm install --frozen-lockfile`) and build (`pnpm build:site`) commands |
| Output | Build Output API, assembled by `scripts/build-site.mjs` (static files, one function, routing) |
| Node.js | 24.x |
| Domains | `l2api.dev`; `www.l2api.dev` (redirects to `l2api.dev`, a domain setting); `docs.l2api.dev` and `explorer.l2api.dev` (permanent redirects in `scripts/build-site.mjs`, kept indefinitely); `lineage2-api.vercel.app` (pages redirect permanently to `l2api.dev`, `/api` is still served) |
| Deployment Protection | previews and deployment URLs need a Vercel login or the automation bypass secret; the custom domains are public |

Project settings apply only to deployments created after they are
saved: after changing one, redeploy (Phase 4 deployed the wrong app
because of this).

## Pushes are manual

Every push to `main` deploys production, and every push to another
branch builds a preview. Only the maintainer pushes, by hand.
Automated tools and AI agents commit locally and stop there: no
`git push`, no force-push, no remote branch deletion.

## API protection

### Live WAF configuration (verified 2026-12-09)

Rate limiting is enforced at the platform layer (Vercel Firewall),
not in application code:

| Scope | Limit | Action |
|---|---:|---|
| `/api/*` | 60 requests / 10 seconds / IP | `429 Too Many Requests` |

This is the rule the public docs promise
(`apps/docs/src/content/docs/limitations.mdx`, "Rate limits"). If
the dashboard rule ever changes, update that page and this table in
the same commit — this file is the written record that keeps docs
and platform from drifting.

**Single-rule constraint:** the Vercel free plan allows exactly one
custom WAF rule; additional rules require a paid plan. A stricter
dedicated rule for `/api/*/raw/*` is therefore **deferred** — raw
endpoints share the global `/api/*` budget. Revisit only if the
project moves to a paid plan for other reasons, or a documented
abuse signal shows raw routes need their own ceiling. `/api/openapi.json`
also shares the global rule; its long CDN TTL keeps origin traffic
negligible.

### Standing invariants

These hold in production today and must survive every deploy:

- Platform-level rate limiting for `/api/*` stays enabled (see above).
- Application-level Redis/Upstash rate limiting stays out of v1 unless platform limits prove insufficient.
- API error responses use `Cache-Control: no-store` (covered by `tests/responses.test.ts`).
- List endpoints clamp `limit` to the documented maximum of 200.

Tune limits from real traffic, not from imagined traffic.

## Billing / spend safety

Ongoing monitoring:

- Keep spend notifications / alerts enabled in Vercel.
- Check project usage after any distribution push (forum posts, blog mentions, creator coverage).
- Watch function invocations and bandwidth.

Tools: `vercel billing usage --since <day> --until <day>` (one day
per query: Hobby refuses `--breakdown` and `--group-by`), and
`node scripts/audit/vercel-usage-sample.mjs --since 25m`, which splits
the last 30 minutes of function use by project, route and user agent.

Usage after the migration (whole account, which also holds the
unrelated `tsapko-me` and `zhovtyi` projects):

| Per day | Nov 2–18 (before, Next.js) | Dec 5–8 (after) |
|---|---:|---:|
| Active CPU | 0.138 h | 0.035 h |
| CDN requests | about 34k | about 15.5k |
| Function invocations | 3.6k–34k | about 630 |

At that pace a month needs about 1 of the 4 included CPU-hours.
