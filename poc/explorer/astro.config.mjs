// @ts-check
import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../..");
const legacy = path.join(here, "legacy");
const shims = path.join(here, "src/shims");

// Legacy client components that need hydration are swapped for wrappers that
// mark an island boundary (see src/shims/islands.tsx). They are imported both
// with `@/components/...` and with relative paths, so the swap happens at
// resolve time instead of with a plain alias.
const ISLAND_SWAPS = {
  [path.join(legacy, "components/explorer/PaginatedItemSourceTable.tsx")]: path.join(shims, "islands.tsx"),
  [path.join(legacy, "components/explorer/SpawnSummary.tsx")]: path.join(shims, "islands.tsx"),
};

/** @returns {import("vite").Plugin} */
function islandSwaps() {
  return {
    name: "l2api-poc-island-swaps",
    enforce: "pre",
    async resolveId(source, importer, options) {
      if (!importer || importer.startsWith(shims)) return null;
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
      if (resolved && ISLAND_SWAPS[resolved.id]) return ISLAND_SWAPS[resolved.id];
      return null;
    },
  };
}

export default defineConfig({
  site: "https://l2api.dev",
  base: "/explorer",
  trailingSlash: "never",
  build: { format: "file" },
  integrations: [react()],
  vite: {
    plugins: [islandSwaps()],
    resolve: {
      alias: [
        { find: /^next\/link$/, replacement: path.join(shims, "next-link.tsx") },
        { find: /^@\/components\/Link$/, replacement: path.join(shims, "next-link.tsx") },
        { find: /^next\/navigation$/, replacement: path.join(shims, "next-navigation.ts") },
        { find: /^next\/image$/, replacement: path.join(shims, "next-image.tsx") },
        { find: /^@\/lib\/api\/client$/, replacement: path.join(shims, "api-client.ts") },
        { find: /^@\/lib\/world-map$/, replacement: path.join(legacy, "lib/world-map.ts") },
        { find: /^@\/interlude-big-map\.png$/, replacement: path.join(legacy, "interlude-big-map.webp") },
        { find: /^@\/components\/explorer\//, replacement: path.join(legacy, "components/explorer") + "/" },
        // Canonical data layer, DTO types and query logic from the API repo.
        { find: /^@\//, replacement: path.join(repoRoot, "src") + "/" },
      ],
    },
  },
});
