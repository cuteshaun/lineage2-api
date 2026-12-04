/**
 * Stand-in for `next/link` / `@/components/Link`: a plain anchor.
 *
 * - Root-relative hrefs get the Astro base (`/explorer`).
 * - During the static build only, `/{chronicle}/npcs/{id}` is rewritten to
 *   the canonical `/{chronicle}/monsters/{id}` when the id is a monster
 *   (the set is installed by src/lib/build-data.ts). Client code never
 *   reaches that branch, so no server module enters browser bundles.
 * - No prefetching, no client router: static pages navigate natively.
 */
import type { AnchorHTMLAttributes, ReactNode } from "react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

type Href = string | { pathname?: string; query?: Record<string, string | number | undefined> };

declare global {
  // eslint-disable-next-line no-var
  var __l2CanonicalPath: ((path: string) => string) | undefined;
}

function hrefToString(href: Href): string {
  if (typeof href === "string") return href;
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(href.query ?? {})) if (v !== undefined) qs.set(k, String(v));
  const q = qs.toString();
  return (href.pathname ?? "") + (q ? `?${q}` : "");
}

export function withBase(href: string): string {
  if (!href.startsWith("/") || href.startsWith("//")) return href;
  let path = href;
  if (import.meta.env.SSR && globalThis.__l2CanonicalPath) path = globalThis.__l2CanonicalPath(path);
  return path === "/" ? BASE || "/" : BASE + path;
}

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  href: Href;
  children?: ReactNode;
  prefetch?: boolean | null;
  replace?: boolean;
  scroll?: boolean;
};

export default function Link({ href, prefetch: _p, replace: _r, scroll: _s, ...rest }: Props) {
  return <a href={withBase(hrefToString(href))} {...rest} />;
}
