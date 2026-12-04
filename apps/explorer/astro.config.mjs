// @ts-check
import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));
// Build-time data comes from the API app in-process (@l2api/api), which reads
// the dataset from the repository root.
process.env.L2API_ROOT ??= repoRoot;

const iconsDir = path.join(repoRoot, "public/icons");

/** Serves the shared game icons (repo public/icons) at /icons in dev and copies them into the build. */
function sharedIcons() {
  return {
    name: "l2api-shared-icons",
    hooks: {
      "astro:server:setup": ({ server }) => {
        server.middlewares.use("/icons", (req, res, next) => {
          const file = path.join(iconsDir, decodeURIComponent((req.url ?? "").split("?")[0]));
          if (!file.startsWith(iconsDir) || !fs.existsSync(file)) return next();
          res.setHeader("Content-Type", "image/png");
          fs.createReadStream(file).pipe(res);
        });
      },
      "astro:build:done": ({ dir }) => {
        fs.cpSync(iconsDir, path.join(fileURLToPath(dir), "icons"), { recursive: true });
      },
    },
  };
}

export default defineConfig({
  // Served at explorer.l2api.dev for now; the single-domain move sets
  // site: "https://l2api.dev" and base: "/explorer".
  site: "https://explorer.l2api.dev",
  trailingSlash: "never",
  build: { format: "file" },
  integrations: [react(), sharedIcons()],
});
