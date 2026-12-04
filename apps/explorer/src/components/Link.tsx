import type { AnchorHTMLAttributes } from "react";
import { href as withBase } from "@/lib/href";

/** A plain anchor for explorer paths (static site: no client router, no prefetch). */
export default function Link({ href, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return <a href={withBase(href)} {...rest} />;
}
