/**
 * Links inside the explorer (browser-safe). Paths are written root-relative
 * ("/interlude/items/57") and get the deployment base here, so moving the
 * explorer under /explorer is a config change only.
 */
import { isMonsterNpcType } from "@l2api/core/query";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

declare global {
  // Installed by src/lib/site.ts during the static build only.
  // eslint-disable-next-line no-var
  var __l2CanonicalPath: ((path: string) => string) | undefined;
}

export function href(path: string): string {
  if (!path.startsWith("/") || path.startsWith("//")) return path;
  let p = path;
  if (import.meta.env.SSR && globalThis.__l2CanonicalPath) p = globalThis.__l2CanonicalPath(p);
  return p === "/" ? BASE || "/" : BASE + p;
}

/** Canonical page of an NPC: monsters live under /monsters. */
export function npcHref(chronicle: string, id: number, npcType: string | null | undefined): string {
  return href(`/${chronicle}/${isMonsterNpcType(npcType) ? "monsters" : "npcs"}/${id}`);
}
