// @ts-check
import { defineConfig } from "astro/config";
import { fileURLToPath } from "node:url";

// The numbers on the landing come from the API app in-process
// (src/lib/stats.ts), which reads the dataset from the repository root.
process.env.L2API_ROOT ??= fileURLToPath(new URL("../..", import.meta.url));

// A static HTML generator only: no integrations, no adapter, no client
// JavaScript. The output is assembled with the API function by
// scripts/build-site.mjs at the repository root.
export default defineConfig({
  site: "https://l2api.dev",
  trailingSlash: "never",
  build: { format: "file" },
  image: {
    // Landing images are converted to WebP losslessly, in all four channels
    // (`exact`): smaller files, the same pixels, verified after every build
    // by scripts/check-images.mjs. Never switch this to lossy.
    service: { entrypoint: "astro/assets/services/sharp", config: { webp: { lossless: true, effort: 6, exact: true } } },
  },
});
