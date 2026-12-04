// Bundles the Hono app and every route handler into one ESM file for a
// serverless function (the dataset itself is NOT bundled: it is read from
// data/generated at runtime and shipped with the function via includeFiles).
//   node poc/api/scripts/bundle.mjs <outfile>
import { build } from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const outfile = path.resolve(process.argv[2] ?? path.join(here, "../dist/index.mjs"));

const result = await build({
  entryPoints: [path.join(here, "../src/vercel.ts")],
  outfile,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  tsconfig: path.join(here, "../tsconfig.json"),
  // CJS dependencies inside an ESM bundle need a `require`.
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  metafile: true,
  minify: false,
  legalComments: "none",
});
const bytes = Object.values(result.metafile.outputs).reduce((n, o) => n + o.bytes, 0);
console.log(`bundled ${outfile} (${(bytes / 1024).toFixed(0)} KB)`);
