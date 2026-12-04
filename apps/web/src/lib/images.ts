/**
 * The landing's images as lossless WebP with content-hashed URLs, generated
 * at build time from the PNGs in src/assets/landing (original dimensions,
 * no resizing; the encoder is configured in astro.config.mjs).
 */
import { getImage } from "astro:assets";
import stormbringer from "../assets/landing/stormbringer.png";
import sponsorHeart from "../assets/landing/07_sponsor_heart.png";
import statsSword from "../assets/landing/09_stats_sword.png";
import sparkle from "../assets/landing/02_interlude_sparkle.png";
import orchid from "../assets/landing/bloody1-orchid.png";
import forgottenBlade from "../assets/landing/forgotten-blade.png";
import gatekeeper from "../assets/landing/gatekeeper.png";
import eyeMonster from "../assets/landing/eye-monster.png";
import dropsSpoil from "../assets/landing/drops-spoil.png";
import quests from "../assets/landing/quests.png";
import compass from "../assets/landing/compass-pixel.png";

const SOURCES = {
  stormbringer,
  sponsorHeart,
  statsSword,
  sparkle,
  orchid,
  forgottenBlade,
  gatekeeper,
  eyeMonster,
  dropsSpoil,
  quests,
  compass,
};

type LandingImages = Record<keyof typeof SOURCES, string>;
let images: Promise<LandingImages> | undefined;

/** Image name → URL of its lossless WebP (converted once per build). */
export function landingImages(): Promise<LandingImages> {
  images ??= Promise.all(
    Object.entries(SOURCES).map(async ([name, src]) => [name, (await getImage({ src, format: "webp" })).src] as const)
  ).then((entries) => Object.fromEntries(entries) as LandingImages);
  return images;
}
