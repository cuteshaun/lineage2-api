# Phase 4 — Hono API and static Astro landing

Status: **implemented and validated locally, not deployed.** Commits are on the local `migration/phase-4` branch; nothing was pushed. `l2api.dev` still runs the Next.js app. Domains and firewall were not touched.

Measurements: Apple silicon, Node 22.16.

## What changed

`l2api.dev` no longer needs Next.js. One deployment serves:

- **the landing** (`apps/web`): static Astro pages (`/`, `/about`, the 404 page, `robots.txt`, `sitemap.xml`); no React, no SSR, no hydration, no adapter. The only script is Umami analytics;
- **the API** (`apps/api`): the existing Hono app as **one** Vercel function for `/api` and `/api/*`, bundled with esbuild (304 KB) and shipped with the dataset (39 MB).

The root Next.js app is removed: the landing pages, the 31 one-line `src/app/api/**` route files, `next.config.ts` and the Next.js dependencies. Lint now uses `typescript-eslint` directly, the same rules `eslint-config-next/typescript` applied.

### How the deployment is built

`vercel.json` (repository root) sets no framework and runs `pnpm build:site`:

1. `apps/web`: `astro build`;
2. `apps/api`: `scripts/bundle.mjs` → `dist/vercel.mjs`;
3. `scripts/build-site.mjs` writes [Build Output API v3](https://vercel.com/docs/build-output-api) to `.vercel/output`, which Vercel deploys as-is:

| Part | Content |
|---|---|
| `static/` | landing, favicons, `landing-icons/`, the 4,002 game icons (`public/icons`) |
| `functions/api.func/` | the bundle, `data/generated/**`, `.vc-config.json` (Node.js 24, Node launcher, 10 s limit) |
| `config.json` | 10 routes compiled by `@vercel/routing-utils` (the code `vercel build` uses for `vercel.json`): clean URLs, no trailing slash, cache headers, the `/api` rewrite, the 404 page; previews add `X-Robots-Tag: noindex` |

The rewrite sends `/api/<path>` to the function as `/api?__l2path=<path>`; `apps/api/src/vercel.ts` restores the original path if the platform hands over the rewritten URL. After assembly the build starts the function from its own directory, as on Vercel, and checks seven responses, one per optional data file. A missing file fails the build instead of degrading responses.

## API contract

Run locally against the assembled output (routing emulated), the 63-case contract check matches the Hono origin baseline (`tests/contract/local-hono.json`) on every API case. The other differences come from the platform, not from API behaviour: its default `Cache-Control` on 204, 405 and 308 responses (as production sends today), preview-only `noindex`, and icons served as static files.

Expected against today's production (`tests/contract/production.json`), to be confirmed on the preview:

- unknown API paths (`/api/nope`, `/api`, `/api/interlude`) answer JSON `{"error":"Not found","status":404}` with `no-store` instead of Next.js's HTML page — **the change approved in Phase 1**;
- `icons.missing`: the landing's 404 page instead of Next.js's.

## Landing

**The same design as before.** `/`, `/about` and the 404 page reproduce the Next.js landing: the same markup, styles, text, fonts (the same files, self-hosted with the same fallback metrics) and head tags, page by page. That includes About's Twitter tags, which repeat the home page's, and the Next.js-style 404 page. Compared with production at 390, 768, 1024, 1280 and 1440 px, every page has the same height. The 404 page is pixel-identical. On `/` and `/about` only the scaled images differ, by resampling: the browser shrinks a WebP and a PNG with different sample points. Zoomed side-by-side captures show the same images. Jersey 25 is vendored with its license instead of being fetched from Google at build time.

**The one change: lossless image optimization.** The 11 images the pages show are converted at build time to lossless WebP, at their original dimensions, with content-hashed URLs:

| | Before | Now |
|---|---|---|
| Size of the 11 images | 838 KB PNG | 511 KB WebP (−39%) |
| Header sword (`stormbringer`) | 417 KB | 228 KB |
| Card image (Bloody Orchid) | lossy WebP from `next/image`, 256 px, q75 | lossless, full 384 px original |
| Caching | `max-age=0`: revalidated on every view | `immutable`: no request on repeat views |

`scripts/check-images.mjs` runs after every landing build: each WebP must match its PNG source in size, alpha channel and every visible pixel, or the build fails. The other files in `public/landing-icons` (including `og-image.jpg`) keep their URLs.

## Measurements

| | Next.js (Phase 0) | Now |
|---|---|---|
| Build | ~19 s | 4.0 s (landing with image conversion and check, bundle, assembly with smoke test) |
| API functions | one per route family | one function |
| Cold start, local CPU | 330 ms startup + 230 ms data | 15 ms import + ~200 ms data |
| Warm request, local CPU | 0.3–0.5 ms (overhead alone) | 0.1–0.2 ms per detail, ~0.5 ms for a 50-row search |

## Tests and results

| Check | Result |
|---|---|
| `pnpm test` | 26 files, 145/145 (10 new: the function adapter over HTTP, the route table) |
| Typecheck | root, scripts, landing (`astro sync && tsc`): OK |
| Lint | 0 errors, the same 9 warnings as before |
| `pnpm build:site` | OK; images pixel-identical (838 → 511 KB); function smoke test 7/7 |
| `pnpm build:explorer`, `pnpm build:docs` | OK |
| Contract check (local, emulated routing) | every API case matches the Hono origin |
| Design parity with production | same page heights at 5 widths; 404 pixel-identical; `/` and `/about` differ only by image resampling |

## Deploying (needs your approval)

The existing `lineage2-api` project needs no dashboard change: `vercel.json` in the commit sets the framework and commands.

1. Push `migration/phase-4`. The preview builds the new deployment; I check it with the bypass secret: the contract check against `production.json`, pages, headers, `robots.txt`, `noindex`, function logs and cold starts.
2. Merging the PR switches `l2api.dev`. Rollback: Instant Rollback to the last Next.js deployment.

## Open items

- The stats row stays hard-coded: "Drops & Spoil 40,878" is not a count the dataset reproduces, so it is not computed at build time.
- Single-domain consolidation (docs and explorer under `l2api.dev`) is Phase 5.
