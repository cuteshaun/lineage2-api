#!/usr/bin/env node
/**
 * The landing's images are converted to WebP at build time and must stay
 * pixel-identical to their PNG sources (src/assets/landing): the same size,
 * the same alpha channel, the same colour in every visible pixel. (Colour
 * hidden under fully transparent pixels is never displayed and may differ.)
 * Fails the build otherwise.
 *
 *   node scripts/check-images.mjs   (after `astro build`)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const app = fileURLToPath(new URL("..", import.meta.url));
const sources = path.join(app, "src/assets/landing");
const built = path.join(app, "dist/_astro");
const pixels = (file) => sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

let failed = 0;
let before = 0;
let after = 0;
for (const name of fs.readdirSync(sources).filter((f) => f.endsWith(".png"))) {
  const stem = name.slice(0, -".png".length);
  const outputs = fs.readdirSync(built).filter((f) => f.startsWith(`${stem}.`) && f.endsWith(".webp"));
  if (outputs.length !== 1) {
    console.error(`${name}: expected one WebP in dist/_astro, found ${outputs.length}`);
    failed++;
    continue;
  }
  const a = await pixels(path.join(sources, name));
  const b = await pixels(path.join(built, outputs[0]));
  let changed = a.info.width !== b.info.width || a.info.height !== b.info.height ? Infinity : 0;
  for (let i = 0; changed === 0 && i < a.data.length; i += 4) {
    if (a.data[i + 3] !== b.data[i + 3]) changed++;
    else if (a.data[i + 3] > 0 && (a.data[i] !== b.data[i] || a.data[i + 1] !== b.data[i + 1] || a.data[i + 2] !== b.data[i + 2])) changed++;
  }
  if (changed) {
    console.error(`${name}: ${outputs[0]} is not pixel-identical`);
    failed++;
  }
  before += fs.statSync(path.join(sources, name)).size;
  after += fs.statSync(path.join(built, outputs[0])).size;
}
if (failed) process.exit(1);
console.log(`images: pixel-identical, ${(before / 1024).toFixed(0)} KB PNG -> ${(after / 1024).toFixed(0)} KB WebP`);
