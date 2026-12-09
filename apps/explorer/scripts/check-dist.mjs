#!/usr/bin/env node
/**
 * Checks the built static explorer (dist/, served at l2api.dev/explorer)
 * before it can be deployed:
 *   - every link and asset under /explorer resolves to a built file, and
 *     every /icons/ reference to a shared icon (repo public/icons);
 *   - no page links to a redirect stub (links must use canonical URLs);
 *   - every page has a title, a description and a self-referencing
 *     canonical URL, and titles and descriptions are unique;
 *   - no section renders a heading without content.
 * Links to the rest of l2api.dev (landing, docs, API) are checked on the
 * assembled site (scripts/check-site.mjs). Prints a size summary. Exits 1
 * on any failure.
 *
 *   node scripts/check-dist.mjs [distDir]
 */
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dist = path.resolve(process.argv[2] ?? fileURLToPath(new URL("../dist", import.meta.url)));
const icons = fileURLToPath(new URL("../../../public/icons", import.meta.url));
const BASE = "/explorer";
const SITE = `https://l2api.dev${BASE}`;

// Item ids the dataset links to but the API does not serve (404 there too).
const KNOWN_DEAD_LINKS = new Set(["/interlude/items/65336"]);

const files = readdirSync(dist, { recursive: true }).filter((f) => statSync(path.join(dist, f)).isFile());
const pages = files.filter((f) => f.endsWith(".html"));
const fileSet = new Set(files.map((f) => `/${f.split(path.sep).join("/")}`));

/** URL path → built file, as the host serves it (cleanUrls). */
function resolve(urlPath) {
  if (urlPath === "/") return "/index.html";
  for (const candidate of [urlPath, `${urlPath}.html`, `${urlPath}/index.html`]) {
    if (fileSet.has(candidate)) return candidate;
  }
  return null;
}

const isStub = (html) => html.includes('http-equiv="refresh"');
const errors = [];
const titles = new Map();
const descriptions = new Map();
const stubs = new Set();
const sizes = [];
let links = 0;
const deadLinks = new Map();
const stubLinks = new Map();

const htmlByFile = new Map();
for (const f of pages) {
  const html = readFileSync(path.join(dist, f), "utf8");
  htmlByFile.set(f, html);
  if (isStub(html)) stubs.add(`/${f}`);
}

for (const [f, html] of htmlByFile) {
  const urlPath = `/${f.replace(/\.html$/, "").replace(/(^|\/)index$/, "")}`.replace(/\/$/, "") || "/";
  if (stubs.has(`/${f}`)) continue;
  sizes.push([urlPath, Buffer.byteLength(html)]);

  if (f !== "404.html") {
    const title = /<title>([^<]*)<\/title>/.exec(html)?.[1];
    if (!title) errors.push(`${urlPath}: missing <title>`);
    else titles.set(title, [...(titles.get(title) ?? []), urlPath]);
    const description = /<meta name="description" content="([^"]+)"/.exec(html)?.[1];
    if (!description) errors.push(`${urlPath}: missing description`);
    else descriptions.set(description, [...(descriptions.get(description) ?? []), urlPath]);
    const canonical = /<link rel="canonical" href="([^"]+)"/.exec(html)?.[1];
    if (canonical !== `${SITE}${urlPath}`) errors.push(`${urlPath}: canonical is ${canonical}`);
    const empty = /<h2[^>]*>([^<]*)<\/h2>\s*(?:<(astro-(?:static-)?slot)[^>]*><\/\2>\s*)?<\/section>/.exec(html);
    if (empty) errors.push(`${urlPath}: empty section "${empty[1]}"`);
  }

  for (const [, attr] of html.matchAll(/\s(?:href|src)="(\/[^"]*)"/g)) {
    if (attr.startsWith("//")) continue;
    const url = decodeURI(attr.split(/[?#]/)[0]);
    if (url.startsWith("/icons/")) {
      links++;
      if (!existsSync(path.join(icons, url.slice("/icons/".length)))) deadLinks.set(url, (deadLinks.get(url) ?? 0) + 1);
      continue;
    }
    if (url !== BASE && !url.startsWith(`${BASE}/`)) continue;
    const target = url.slice(BASE.length) || "/";
    links++;
    const file = resolve(target);
    if (!file) {
      if (!KNOWN_DEAD_LINKS.has(target)) deadLinks.set(target, (deadLinks.get(target) ?? 0) + 1);
    } else if (stubs.has(file) && target !== "/") {
      stubLinks.set(target, (stubLinks.get(target) ?? 0) + 1);
    }
  }
}

for (const [target, n] of deadLinks) errors.push(`broken link ${target} (${n}×)`);
for (const [target, n] of stubLinks) errors.push(`link to redirect stub ${target} (${n}×)`);
const duplicateTitles = [...titles].filter(([, paths]) => paths.length > 1);
for (const [title, paths] of duplicateTitles) errors.push(`duplicate title "${title}": ${paths.slice(0, 3).join(", ")}${paths.length > 3 ? " …" : ""}`);
for (const [description, paths] of [...descriptions].filter(([, p]) => p.length > 1)) {
  errors.push(`duplicate description "${description.slice(0, 60)}…": ${paths.slice(0, 3).join(", ")}${paths.length > 3 ? " …" : ""}`);
}

sizes.sort((a, b) => b[1] - a[1]);
const total = (list) => list.reduce((n, [, s]) => n + s, 0);
const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
const median = sizes[Math.floor(sizes.length / 2)]?.[1] ?? 0;
const p95 = sizes[Math.floor(sizes.length * 0.05)]?.[1] ?? 0;
console.log(
  [
    `dist: ${files.length} files, ${pages.length} HTML (${pages.length - stubs.size} pages, ${stubs.size} redirect stubs)`,
    `HTML: ${(total(sizes) / 1024 / 1024).toFixed(0)} MB, median ${kb(median)}, p95 ${kb(p95)}, max ${kb(sizes[0]?.[1] ?? 0)} (${sizes[0]?.[0]})`,
    `internal links checked: ${links}`,
  ].join("\n")
);
if (!existsSync(path.join(dist, "404.html"))) errors.push("missing 404.html");

if (errors.length) {
  console.error(`\n${errors.length} problem(s):\n${errors.slice(0, 50).join("\n")}${errors.length > 50 ? "\n…" : ""}`);
  process.exit(1);
}
console.log("OK");
