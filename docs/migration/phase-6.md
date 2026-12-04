# Phase 6 — Cleanup audit

Status: **audit only (2026-12-04).** Nothing was deleted, archived or reconfigured; firewall settings are unchanged. The cleanup below waits for your approval.

## State after Phase 5

| What | State |
|---|---|
| Vercel `lineage2-api` | Serves everything. Domains: `l2api.dev`, `www.l2api.dev` (redirects to the apex), `docs.l2api.dev` and `explorer.l2api.dev` (legacy redirects), `lineage2-api.vercel.app`. |
| Firewall | Unchanged since 2026-05-11: one active rule, rate limit on paths starting with `/api`, 60 requests per 10 s per IP (fixed window). |
| Vercel `lineage2-api-explorer` | No domain. 12 deployments (8 ready, including the last Next.js explorer `4fwtq50ir`). No environment variables, no firewall configuration. Linked to this repo; every build skipped. |
| Vercel `lineage2-api-docs` | Only `lineage2-api-docs.vercel.app`, which still serves the old docs: a stale copy of `/docs` whose canonical URLs point to `docs.l2api.dev`. 17 deployments. No environment variables, no firewall configuration. Linked to this repo; every build skipped. |
| GitHub `cuteshaun/lineage2-api-explorer` | Not deployed since Phase 3. Last commit 2026-12-03 (the Phase 0 fixes). Branches `main`, `migration/phase-0`. |
| Branches in this repo | `migration/phase-0`, `-2`, `-3`, `-4`, `-5`: merged. `poc/phase-1` (the dropped PoC) and `ui-explorer` (the pre-monorepo explorer, last commit 2026-07-13): not merged. Tag `v1.0.0-rc.1`. |
| Rollback targets | `ojv0xze8j` (Phase 4) and `opjj7dca4` (last Next.js). Neither has the legacy-subdomain redirects, so rolling back past Phase 5 means moving the two domains back first ([Phase 5](./phase-5.md#cutover)). |

## Usage

The same 26-minute live sample as the Phase 0 baseline (`scripts/audit/vercel-usage-sample.mjs`; Hobby keeps function metrics for 30 minutes only):

| Project | Phase 0, 01:55–02:21 UTC | After Phase 5, 10:59–11:25 UTC |
|---|---|---|
| `lineage2-api-explorer` | 5,733 ms CPU, 243 invocations | no functions |
| `lineage2-api` | 1,650 ms, 10 invocations (2 cold starts, about 0.7 s each) | 12,754 ms, 1,041 invocations: 12.3 ms each; 1 cold start (21 ms), 2 pre-warmed instances (1,290 ms) |

The explorer no longer uses any function CPU. The API's CPU now follows external traffic: 960 of the 1,041 invocations came from one client, user agent `L2Base/1.0 (Research)`, below the firewall limit. The window starts right after the cutover deployment, and every deployment starts with an empty CDN cache, so it likely overstates the steady state. If that client kept this pace around the clock, the API alone would use about 5.9 CPU-hours a month, above Hobby's normal 4 (the account has a temporary 3× increase until 2027-01-02).

Recommendation: sample again at different times over the next days, and check `vercel billing usage` for the month before 2027-01-02. Act only on a sustained pattern; a stricter firewall rule needs your approval.

## Cleanup plan

| # | Step | Why | Risk | Needs |
|---|---|---|---|---|
| 1 | Delete the Vercel project `lineage2-api-explorer` | No domain, no builds, nothing to keep | Irreversible: its old deployments go too | Your approval |
| 2 | Delete the Vercel project `lineage2-api-docs` | Same; also removes the stale `lineage2-api-docs.vercel.app` copy | Irreversible | Your approval |
| 3 | Remove `apps/explorer/vercel.json` and `apps/docs/vercel.json` | They only make 1 and 2 skip builds | None once 1 and 2 are done | PR |
| 4 | Remove the `.next` entries from `.gitignore` and `eslint.config.mjs` | Next.js is gone since Phase 4 | None | PR |
| 5 | Delete `tests/contract/local-next.json`; re-record `tests/contract/production.json` from the new production | The Next.js origin baseline has no use left; production now differs from the recorded one by the approved changes | Changes the baseline future checks compare against | PR, with your OK on the new baseline |
| 6 | `AGENTS.md`: the roadmap still presents the architecture split ("Phase 3 — Architecture Split") as future work and forbids starting it; the production status says the old explorer repo and projects go in Phase 6 | Done in Phases 2–5 | None | PR |
| 7 | Archive `cuteshaun/lineage2-api-explorer`, after a last README commit pointing to `apps/explorer` | Superseded | Reversible (unarchive) | Your approval; archiving is a GitHub setting (no GitHub CLI or token here), so you click it or give me a token |
| 8 | Delete the merged `migration/*` branches here and `migration/phase-0` in the old repo | History is in `main` | Low | Your approval |
| 9 | Tag `ui-explorer` and `poc/phase-1` (`archive/ui-explorer`, `archive/poc-phase-1`), then delete the branches | Unmerged history stays reachable through the tags | Low | Your approval |
| 10 | Search Console: submit `l2api.dev/docs/sitemap-index.xml` and `l2api.dev/explorer/sitemap.xml`; watch the old URLs drop out over the following weeks | Site move | — | You (no access here) |
| 11 | Optional: redirect `lineage2-api.vercel.app` to `l2api.dev` | It serves a duplicate of the site (canonical URLs already point to l2api.dev) | API clients using that host would start getting redirects | Your call |

Order: 1 and 2 first, then one PR with 3 to 6, then 7 to 9; 10 at any time. Not planned: deleting old deployments of `lineage2-api`.
