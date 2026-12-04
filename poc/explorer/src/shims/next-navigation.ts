/**
 * Stand-in for `next/navigation` in a static site.
 *
 * `notFound()` throws: static pages are only generated for existing ids, so
 * reaching it during the build is a bug. Hooks read the real browser URL;
 * during the static build `usePathname()` returns the page being rendered
 * (set by the page before rendering — the build renders one page at a time).
 */
import { withBase } from "./next-link";

declare global {
  // eslint-disable-next-line no-var
  var __l2Pathname: string | undefined;
}

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

export class NotFoundError extends Error {
  constructor() {
    super("notFound() reached during static generation");
  }
}

export function notFound(): never {
  throw new NotFoundError();
}

export function redirect(url: string): never {
  throw new Error(`redirect(${url}) is not supported in the static explorer`);
}

export function usePathname(): string {
  if (typeof window === "undefined") return globalThis.__l2Pathname ?? "/";
  const p = window.location.pathname;
  return p.startsWith(BASE) ? p.slice(BASE.length) || "/" : p;
}

export function useSearchParams(): URLSearchParams {
  return new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
}

export function useRouter() {
  return {
    push: (url: string) => window.location.assign(withBase(url)),
    replace: (url: string) => window.location.replace(withBase(url)),
    back: () => window.history.back(),
    forward: () => window.history.forward(),
    refresh: () => window.location.reload(),
    prefetch: () => undefined,
  };
}
