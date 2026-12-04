import path from "node:path";
import type { NextConfig } from "next";

// Only the production deployment should be indexable. Preview/development
// deployments get an authoritative `X-Robots-Tag: noindex` on every route —
// stronger than robots.txt, since it suppresses indexing even for URLs
// discovered from other sources (e.g. leaked Vercel preview URLs).
const isProduction = process.env.VERCEL_ENV === "production";

// Game icons under /icons/* (the files every `iconFile` field points to).
// Their URLs are not content-hashed, so they must not be cached as
// `immutable`: a re-extracted icon keeps its filename. One day of browser
// caching plus a week of stale-while-revalidate removes the per-view
// revalidation request (the platform default is `max-age=0,
// must-revalidate`) while a changed icon still propagates within a day.
const ICON_CACHE_CONTROL = "public, max-age=86400, stale-while-revalidate=604800";

const nextConfig: NextConfig = {
  // Pin Turbopack's workspace root to this project directory. Without this,
  // Next auto-detects multiple lockfiles (e.g. a stray ~/package-lock.json)
  // and may infer the wrong root, which breaks module resolution.
  turbopack: {
    root: path.resolve(__dirname),
  },
  // Workspace packages ship TypeScript source; Next compiles them.
  transpilePackages: ["@l2api/api", "@l2api/core"],
  async headers() {
    const iconHeaders = {
      source: "/icons/:path*",
      headers: [{ key: "Cache-Control", value: ICON_CACHE_CONTROL }],
    };

    if (isProduction) {
      return [iconHeaders];
    }

    return [
      iconHeaders,
      {
        source: "/:path*",
        headers: [
          {
            key: "X-Robots-Tag",
            value: "noindex, nofollow, noarchive",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
