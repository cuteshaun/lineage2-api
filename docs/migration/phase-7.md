# Phase 7 — Technical SEO audit and Google Search Console (plan)

Status: **prepared, not started.** Scope: technical SEO and Search Console only; no redesign of the landing, the docs or the explorer.

## Starting point (checked 2026-12-09)

| Area | State |
|---|---|
| Hosts | One canonical host, `l2api.dev`, HTTPS with HSTS (two years). `www`, `docs.` and `explorer.` answer with one permanent redirect to it. |
| Duplicate host | `lineage2-api.vercel.app` serves the same pages with status 200; their canonical URLs point to `l2api.dev`. |
| `robots.txt` | One file for the domain: keeps crawlers out of `/api/`, the explorer's JSON artifacts and its query-string views; lists three sitemaps. |
| Sitemaps | 14,520 URLs, each a 200 page with a self-referencing canonical (checked by every build). `lastmod` only in the landing's sitemap. |
| Canonical URLs | Self-referencing on every page. 2,750 merged NPC/monster alias URLs are static redirect pages (meta refresh plus canonical to the target). |
| Titles | Unique on every page (explorer checked by its build). |
| Meta descriptions | Unique on the landing and docs; the explorer's 14,513 pages have 13,096 distinct ones (1,417 pages share a description with another page). |
| Social tags | `og:image` and `twitter:card` on the landing and the explorer; the docs have `twitter:card` but no `og:image`. |
| Structured data | None (no JSON-LD). |
| 404 | Status 404 everywhere; the landing and explorer 404 pages also say `noindex`. |
| Language | `lang="en"` on every page; English only, so no hreflang. |
| Page weight | Static HTML; explorer median 9 KB, p95 33 KB, largest 448 KB (`classes/16`). No field data on Core Web Vitals yet. |
| DNS | Nameservers at Porkbun (`*.ns.porkbun.com`), not Vercel. |

## Plan

### 1. Google Search Console (needs you)

1. Add a **Domain property** for `l2api.dev`. It covers the apex, `www`, `docs.` and `explorer.` in one place, so the old subdomain URLs can be watched too. Google verifies it with a DNS TXT record, which has to be added at Porkbun: you add it, or give me a Porkbun API key and I add it.
2. Submit the sitemaps: `https://l2api.dev/sitemap.xml`, `https://l2api.dev/docs/sitemap-index.xml`, `https://l2api.dev/explorer/sitemap.xml`.
3. Inspect a few URLs with URL Inspection (landing, a docs page, an explorer item and monster, two old subdomain URLs) and request indexing for the landing and the docs.
4. Optional: Bing Webmaster Tools, which can import the property from Search Console.

Change of Address does not apply: the old subdomains moved to paths, not to another domain. The permanent redirects carry the move.

### 2. Technical audit (me, read-only on production)

- Crawl every sitemap URL and a sample of legacy URLs: status, redirect chains, canonical, robots meta and headers, title and description length.
- Lighthouse (mobile) on the landing, `/about`, a docs page, an explorer list and the heaviest explorer pages; record SEO, accessibility and performance scores.
- Review the 1,417 explorer pages with shared descriptions and the 2,750 alias redirect pages.
- Check how `lineage2-api.vercel.app` and old URLs appear in Search Console once data arrives.

### 3. Fixes (each small, design-neutral, for your decision)

Candidates the audit will confirm or drop:

- Redirect `lineage2-api.vercel.app` pages to `l2api.dev` (leave `/api` alone so no API client changes behaviour).
- `og:image` for the docs, the same image as the landing and the explorer.
- More specific descriptions for the explorer pages that share one.
- JSON-LD where it reflects real content: `WebSite` on the landing, `BreadcrumbList` on explorer pages.
- `lastmod` in the docs and explorer sitemaps only if it can be accurate (Google ignores dates that are not).

### 4. Follow-up after 2–4 weeks

Search Console page indexing, crawl stats and Core Web Vitals (field data) for the new URLs; the old subdomain URLs should show as "Page with redirect".

## Acceptance

- The Domain property is verified and the three sitemaps are processed without errors.
- Sitemap URLs are indexed, or each exclusion has a known reason.
- Old subdomain URLs are reported as redirects, not as errors or duplicates.
- No unexpected `noindex`, canonical or redirect issues in the crawl; Lighthouse SEO 100 on the audited pages.
