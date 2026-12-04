// Static output analysis for the explorer PoC:
//   node poc/scripts/analyze-dist.mjs <dist> <base> [publicRoot]
// Reports file counts, sizes (raw / gzip / brotli), HTML size percentiles by
// page type, JS per page, and broken internal links (hrefs/srcs under <base>
// that do not resolve to a generated file; /icons/* is checked against
// publicRoot when given).
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const [distArg, base = "/explorer", publicRoot] = process.argv.slice(2);
const dist = path.resolve(distArg);

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const files = walk(dist);
const rel = (p) => "/" + path.relative(dist, p).split(path.sep).join("/");
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;
const pct = (arr, p) => arr[Math.min(arr.length - 1, Math.floor(p * arr.length))];

let rawTotal = 0, gzTotal = 0, brTotal = 0;
const byExt = {};
const htmlByType = {};
const jsFiles = [];
for (const f of files) {
  const buf = fs.readFileSync(f);
  const ext = path.extname(f) || "(none)";
  const gz = zlib.gzipSync(buf, { level: 6 }).length;
  const br = /\.(html|json|js|css|svg)$/.test(f) ? zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }).length : buf.length;
  rawTotal += buf.length; gzTotal += gz; brTotal += br;
  (byExt[ext] ??= { n: 0, raw: 0, gz: 0, br: 0 });
  byExt[ext].n++; byExt[ext].raw += buf.length; byExt[ext].gz += gz; byExt[ext].br += br;
  const r = rel(f);
  if (ext === ".html") {
    const type = r.replace(/\/\d+(\.html|\/)/, "/{id}$1").replace(/\/\d+\.html$/, "/{id}.html");
    (htmlByType[type] ??= []).push({ r, raw: buf.length, gz, br });
  }
  if (ext === ".js") jsFiles.push({ r, raw: buf.length, gz });
}

console.log(`files: ${files.length}  raw: ${mb(rawTotal)}  gzip: ${mb(gzTotal)}  brotli(text): ${mb(brTotal)}`);
for (const [ext, s] of Object.entries(byExt).sort((a, b) => b[1].raw - a[1].raw)) {
  console.log(`  ${ext.padEnd(7)} n=${String(s.n).padStart(6)}  raw=${mb(s.raw).padStart(9)}  gzip=${mb(s.gz).padStart(8)}  brotli=${mb(s.br).padStart(8)}`);
}

console.log("\nHTML by page type (raw / brotli):");
for (const [type, list] of Object.entries(htmlByType).sort((a, b) => b[1].length - a[1].length)) {
  const raws = list.map((x) => x.raw).sort((a, b) => a - b);
  const brs = list.map((x) => x.br).sort((a, b) => a - b);
  const max = list.reduce((m, x) => (x.raw > m.raw ? x : m));
  console.log(`  ${type.padEnd(34)} n=${String(list.length).padStart(5)}  p50=${kb(pct(raws, 0.5)).padStart(9)} p95=${kb(pct(raws, 0.95)).padStart(9)} max=${kb(max.raw).padStart(9)} (${max.r})  | br p50=${kb(pct(brs, 0.5))} p95=${kb(pct(brs, 0.95))} max=${kb(Math.max(...brs))}`);
}
const allHtml = Object.values(htmlByType).flat().map((x) => x.raw).sort((a, b) => a - b);
console.log(`  ALL n=${allHtml.length} p50=${kb(pct(allHtml, 0.5))} p95=${kb(pct(allHtml, 0.95))} >200KB: ${allHtml.filter((x) => x > 204800).length}`);

console.log("\nJS chunks:");
for (const j of jsFiles.sort((a, b) => b.raw - a.raw)) console.log(`  ${j.r.padEnd(60)} raw=${kb(j.raw).padStart(9)} gzip=${kb(j.gz).padStart(8)}`);

// --- link check ---------------------------------------------------------------
const existing = new Set(files.map(rel));
const resolves = (urlPath) => {
  const p = urlPath.slice(base.length) || "/";
  return existing.has(p) || existing.has(`${p}.html`) || existing.has(`${p}/index.html`) || (p === "/" && existing.has("/index.html"));
};
const broken = new Map();
let checked = 0, iconRefs = new Set();
for (const list of Object.values(htmlByType)) {
  for (const { r } of list) {
    const html = fs.readFileSync(path.join(dist, r), "utf8");
    for (const m of html.matchAll(/(?:href|src)="([^"#?]+)/g)) {
      const u = m[1];
      if (u.startsWith(base + "/") || u === base) {
        checked++;
        if (!resolves(u)) broken.set(u, (broken.get(u) ?? 0) + 1);
      } else if (u.startsWith("/icons/")) iconRefs.add(u);
    }
  }
}
console.log(`\nlinks under ${base}: ${checked} checked, ${broken.size} distinct broken`);
for (const [u, n] of [...broken].slice(0, 15)) console.log(`  BROKEN ${u} (x${n})`);
if (publicRoot) {
  const missing = [...iconRefs].filter((u) => !fs.existsSync(path.join(publicRoot, u)));
  console.log(`icon refs: ${iconRefs.size} distinct, missing in ${publicRoot}: ${missing.length}`, missing.slice(0, 5));
}
