import NextLink from "next/link";
import type { ComponentProps } from "react";

/**
 * `next/link` with prefetching disabled by default.
 *
 * Next.js prefetches every static/ISR route whose link enters the viewport.
 * Explorer pages carry dozens to hundreds of entity links (the quests
 * catalog ~630), and with on-demand ISR each prefetch of a page that has not
 * been generated yet runs a server render plus its API calls. Navigation
 * still works; the page is fetched on click instead of ahead of time.
 *
 * Import this instead of `next/link` (enforced by ESLint). Pass
 * `prefetch={true}` explicitly where prefetching is genuinely wanted.
 */
export default function Link({ prefetch = false, ...props }: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={prefetch} {...props} />;
}
