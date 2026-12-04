/**
 * Renders the existing explorer page components (Next.js App Router
 * server components) at build time, without Next.js.
 *
 * Pages are async functions that fetch through `@/lib/api/client` (swapped
 * for the in-process Hono client) and return JSX. Classic React SSR cannot
 * render async components, so the few nested ones (hennas page) are
 * resolved here before rendering.
 */
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import ChronicleLayout from "../../legacy/app/[chronicle]/layout";

type Params = Record<string, string>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type PageFn = (props: any) => Promise<ReactNode>;

async function resolveAsync(node: ReactNode): Promise<ReactNode> {
  if (Array.isArray(node)) return Promise.all(node.map(resolveAsync));
  if (!isValidElement(node)) return node;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const el = node as ReactElement<any>;
  if (typeof el.type === "function" && el.type.constructor.name === "AsyncFunction") {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return resolveAsync(await (el.type as any)(el.props));
  }
  if (el.props && el.props.children !== undefined) {
    return cloneElement(el, { children: await resolveAsync(el.props.children) });
  }
  return el;
}

export async function renderLegacyPage(
  Page: PageFn,
  params: Params,
  searchParams: Record<string, string> = {}
): Promise<ReactNode> {
  globalThis.__l2Pathname = `/${Object.values(params).join("/")}`;
  const p = Promise.resolve(params);
  const page = await Page({ params: p, searchParams: Promise.resolve(searchParams) });
  return resolveAsync(await ChronicleLayout({ children: await resolveAsync(page), params: p }));
}

/** Wraps arbitrary content in the legacy chronicle layout (nav + footer). */
export async function renderInLayout(chronicle: string, children: ReactNode, pathname: string): Promise<ReactNode> {
  globalThis.__l2Pathname = pathname;
  return ChronicleLayout({ children, params: Promise.resolve({ chronicle }) });
}
