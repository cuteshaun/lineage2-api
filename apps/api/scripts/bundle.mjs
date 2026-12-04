// Bundles the Vercel function entry (src/vercel.ts): the Hono app, every
// route handler, @l2api/core and the OpenAPI document, into one ESM file.
// The dataset is not bundled: the function reads data/generated at runtime
// (scripts/build-site.mjs copies it next to the bundle).
//
//   node scripts/bundle.mjs [outfile]   (default: dist/vercel.mjs)
import { build } from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const outfile = path.resolve(process.argv[2] ?? path.join(here, "../dist/vercel.mjs"));

const result = await build({
  entryPoints: [path.join(here, "../src/vercel.ts")],
  outfile,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  // CommonJS dependencies inside an ESM bundle need `require`.
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  legalComments: "none",
  metafile: true,
  logLevel: "warning",
});
const bytes = Object.values(result.metafile.outputs).reduce((n, o) => n + o.bytes, 0);
console.log(`bundled ${path.relative(process.cwd(), outfile)} (${(bytes / 1024).toFixed(0)} KB)`);
