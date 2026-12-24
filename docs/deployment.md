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
| Node.js | `engines.node` in `package.json` selects the major version, for the build and for the function; it overrides the version in the project settings (24.x). Vercel chooses the minor version |
| pnpm | Vercel selects the major version, pnpm itself the exact release; see [below](#which-pnpm-a-deployment-uses) |
| Domains | `l2api.dev`; `www.l2api.dev` (redirects to `l2api.dev`, a domain setting); `docs.l2api.dev` and `explorer.l2api.dev` (permanent redirects in `scripts/build-site.mjs`, kept indefinitely); `lineage2-api.vercel.app` (pages redirect permanently to `l2api.dev`, `/api` is still served) |
| Deployment Protection | previews and deployment URLs need a Vercel login or the automation bypass secret; the custom domains are public |

The Node.js and pnpm versions are named in `package.json` only. CI
reads them there too, so an upgrade is one change in one file.

Project settings apply only to deployments created after they are
saved: after changing one, redeploy (Phase 4 deployed the wrong app
because of this).

### Which pnpm a deployment uses

`packageManager` names an exact release, but Vercel does not promise
to use it:

- Its [documentation](https://vercel.com/docs/package-managers) says
  that the version of the lock file decides, also for a project with
  its own install command: 9.0 stands for pnpm 9 or 10. Pinning a
  release needs Corepack, an experimental feature that the project
  variable `ENABLE_EXPERIMENTAL_COREPACK` turns on. Nothing here relies
  on it.
- In the source code of its builder (read on 2026-12-22),
  `packageManager` selects the major version.
- pnpm 10 then switches to the release in `packageManager` by itself
  ([`managePackageManagerVersions`](https://pnpm.io/10.x/settings#managepackagemanagerversions),
  on by default). An older pnpm 10 did so in a local test.

So the named release should be the one that runs. **No deployment log
has confirmed that yet.** Check the log of the first preview, and again
after each change of a version:

- The install step ends with `using pnpm v…`.
- The summary of the site build has a line `built by`, with the
  versions of pnpm and Node.js.

If another release runs, set `ENABLE_EXPERIMENTAL_COREPACK` to `1` in
the project settings. Write the result down here in either case.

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

**Only one rate limit is available.** The Hobby plan allows three custom
firewall rules per project, but only one of them can be a rate limit
([Vercel docs](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting),
checked 2026-12-22). A stricter limit for `/api/*/raw/*` therefore needs
a paid plan and stays **deferred**: raw endpoints share the `/api/*`
budget. The other two rules can block or challenge traffic, for example
an abusive crawler. Use them only on a documented abuse signal.
`/api/openapi.json` shares the rate limit too; its long CDN TTL keeps
origin traffic negligible.

### Standing invariants

These hold in production today and must survive every deploy:

- Platform-level rate limiting for `/api/*` stays enabled (see above).
- Application-level Redis/Upstash rate limiting stays out of v1 unless platform limits prove insufficient.
- API error responses use `Cache-Control: no-store` (covered by `tests/responses.test.ts`, unexpected failures by `tests/api-app.test.ts`).
- List endpoints clamp `limit` to the documented maximum of 200.

Tune limits from real traffic, not from imagined traffic.

## Usage checks

- Keep usage notifications enabled in Vercel.
- Check usage after any distribution push (forum posts, blog mentions, creator coverage).
- Compare CDN requests, active CPU and stored deployments with the
  plan's limits. The limits, the point at which to act and the first
  step are in [`limitations.md`](./limitations.md#infrastructure-thresholds).
- Do not write account numbers into this repository.

Tools: `vercel billing usage --since <day> --until <day>` (one day
per query: Hobby refuses `--breakdown` and `--group-by`), and
`node scripts/audit/vercel-usage-sample.mjs --since 25m`, which splits
the last 30 minutes of function use by project, route and user agent.
