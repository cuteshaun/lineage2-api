// PoC only: builds the unchanged apps/docs under the single-domain layout
// (https://l2api.dev/docs, no trailing slashes, one HTML file per page)
// without editing its real config.
//   apps/docs/node_modules/.bin/astro build --config ../../poc/docs-base/astro.config.mjs --root apps/docs
import { fileURLToPath } from "node:url";
import docsConfig from "../../apps/docs/astro.config.mjs";

export default {
  ...docsConfig,
  root: fileURLToPath(new URL("../../apps/docs/", import.meta.url)),
  outDir: fileURLToPath(new URL("./dist/", import.meta.url)),
  site: "https://l2api.dev",
  base: "/docs",
  trailingSlash: "never",
  build: { ...(docsConfig.build ?? {}), format: "file" },
};
