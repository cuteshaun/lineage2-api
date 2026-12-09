# Phase 7 — Technical SEO audit and Google Search Console

Status: **fixes committed on the local branch `migration/phase-7`, not pushed** (pushes are manual, [`docs/deployment.md`](../deployment.md#pushes-are-manual)). Production changes when you push and merge. Design, API contract, architecture and firewall unchanged. Search Console and DNS verification are manual steps (below).

Production after the Phase 6 merge (`8c6q8euva`, `2d57338`) was verified first: every page, 404, redirect, cache-header and sitemap check passes, all 40 legacy subdomain URLs redirect correctly, and the API matches the contract baseline with no differences.

## Audit results

| Area | Finding | Action |
|---|---|---|
| Hosts | One canonical host, HTTPS with HSTS (two years); `www`, `docs.`, `explorer.` redirect in one hop. | None |
| Duplicate host | `lineage2-api.vercel.app` served every page with status 200 (canonical URLs already pointed to l2api.dev). | **Fixed:** its pages redirect permanently to l2api.dev; `/api` stays served there, so no API client changes behaviour. |
| `robots.txt` | Correct: keeps crawlers out of `/api/`, the explorer's JSON artifacts and its query-string views; lists three sitemaps. | None |
| Sitemaps | 14,520 URLs; each is a 200 page with a self-referencing canonical (every build checks this). A production sample of 158 URLs (all landing and docs pages, 150 random explorer pages): all 200, self canonical, no `noindex`. No `lastmod` on the docs and explorer sitemaps. | None: there is no trustworthy per-page date, and Google ignores inaccurate ones. |
| Canonical URLs | Self-referencing on every page; 2,750 merged NPC/monster alias URLs are static redirect pages (meta refresh plus canonical to the target) that nothing links to. | None |
| Titles | Unique on all 14,520 pages. The docs home was "Lineage 2 API \| Lineage 2 API". 5,523 explorer titles are longer than 65 characters (the site name comes last, so truncation only cuts that). | **Fixed** the docs home title ("Lineage 2 API Documentation"; the page heading is unchanged). |
| Meta descriptions | 1,717 explorer pages (1,417 items, 300 NPCs) shared a description in 300 groups, e.g. 31 "Resonance Amulet - 1" variants. | **Fixed:** items that share a name get their id, NPCs that share a name and title their level (as their titles already did). The explorer build now fails on any duplicate description. |
| Open Graph | Complete on the landing and the explorer. The docs announced a large-image Twitter card but had no image. | **Fixed:** the site's social image on every docs page. |
| Structured data | None. | **Added** `WebSite` JSON-LD on the landing home (the site name Google can show in results). Breadcrumb markup was not added: the explorer shows no breadcrumbs, and markup has to match visible content. |
| Redirects | Legacy subdomains, clean URLs and trailing slashes: one hop; `/` of `explorer.` and monsters linked under `/npcs`: two (planned). | None |
| Internal linking | **5,052 explorer pages (35%) have no inbound link from another page**: 3,540 items, 993 NPCs, 510 monsters, 9 henna class pages. List pages show their first 50 rows, their pagination uses query strings that `robots.txt` excludes, and item pages list the first 25 sources. These pages are found through the sitemap only. The docs link to neither the landing nor the explorer. | Open, for your decision (below) |

Each fix changes markup only in `<head>`, in the descriptions, or in an invisible JSON-LD tag: the built pages differ from production in exactly those places (compared with build hashes normalised), and the docs stylesheet is identical.

## Lighthouse (mobile, production)

| Page | Performance | Accessibility | Best practices | SEO | LCP | TBT | CLS |
|---|---:|---:|---:|---:|---:|---:|---:|
| `/` | 98 | 98 | 100 | 100 | 2.3 s | 20 ms | 0 |
| `/about` | 100 | 100 | 100 | 100 | 1.9 s | 0 ms | 0.006 |
| `/docs` | 100 | 96 | 100 | 100 | 1.3 s | 0 ms | 0 |
| `/docs/endpoints` | 100 | 100 | 100 | 100 | 0.9 s | 0 ms | 0 |
| `/explorer/interlude` | 100 | 100 | 100 | 100 | 0.8 s | 0 ms | 0 |
| `/explorer/interlude/items` | 100 | 95 | 100 | 100 | 1.0 s | 0 ms | 0 |
| `/explorer/interlude/items/57` | 100 | 95 | 100 | 100 | 1.0 s | 0 ms | 0 |
| `/explorer/interlude/classes/16` (largest page, 448 KB) | 100 | 94 | 100 | 100 | 1.0 s | 0 ms | 0 |

The accessibility points lost are design matters left as they are: colour contrast (docs, explorer), the landing card's heading level (`h3` after the `h1`), redundant icon alt text in explorer lists.

**Core Web Vitals field data** (real users): not available here. PageSpeed Insights' anonymous quota was exhausted, and the CrUX API needs a key. Search Console's Core Web Vitals report shows it once the property exists, if Google has enough traffic data for the site.

## Verification

Locally: 26 test files, 151 tests; typechecks, lint (the 9 existing warnings), OpenAPI drift gate, landing and explorer typechecks; `pnpm build:site` with every check (explorer: unique titles and descriptions; site: 113,962 links and assets, 14,520 sitemap URLs; function smoke test; lossless images).

Not yet verified on Vercel (no push): after the merge, check that `lineage2-api.vercel.app/` and `/docs/endpoints` answer 308 to l2api.dev while `lineage2-api.vercel.app/api/interlude/items/57` answers 200, that previews still load normally, and rerun the production checks.

## Google Search Console setup (manual)

DNS for `l2api.dev` is at Porkbun (`*.ns.porkbun.com`), so verification needs a TXT record there.

1. In [Search Console](https://search.google.com/search-console), **Add property → Domain**, enter `l2api.dev`. Copy the TXT value it shows (`google-site-verification=…`).
2. In Porkbun: **Domain Management → l2api.dev → DNS → Add record**. Type `TXT`, host empty (the apex), answer the copied value, TTL 600. Leave the existing records (they point the domain to Vercel) as they are.
3. Wait until `dig +short TXT l2api.dev` shows the value (minutes; sometimes longer), then click **Verify**. Keep the record: removing it un-verifies the property.
4. **Sitemaps:** submit `https://l2api.dev/sitemap.xml`, `https://l2api.dev/docs/sitemap-index.xml` and `https://l2api.dev/explorer/sitemap.xml`.
5. **URL Inspection:** inspect `https://l2api.dev/`, `https://l2api.dev/docs` and `https://l2api.dev/explorer/interlude`, and request indexing for them.
6. Optional: [Bing Webmaster Tools](https://www.bing.com/webmasters) can import the verified property from Search Console.

Change of Address does not apply: the old subdomains moved to paths, not to another domain; the permanent redirects carry the move.

After 2–4 weeks: in **Pages**, old subdomain URLs should be "Page with redirect" and sitemap URLs indexed or excluded for a known reason; check **Core Web Vitals** and **Sitemaps** for errors.

## Open, for your decision

- **Orphan explorer pages.** Giving every page an inbound link needs crawlable list pages: for example static, paginated list pages at clean URLs (`/explorer/interlude/items/page/2`), or HTML links to the full source lists. That is a new page set, so it was left out of this phase.
- **Docs → landing and explorer links**, e.g. a sidebar entry for the explorer.
- **Accessibility:** colour contrast and the landing card's heading level are design changes.
