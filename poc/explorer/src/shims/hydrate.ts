/**
 * Client bootstrap for nested legacy islands (see islands.tsx). Loads React
 * and the component only when the page actually contains an island marker.
 */
type Loader = () => Promise<Record<string, unknown>>;

const LOADERS: Record<string, Loader> = {
  SourceTable: () => import("../islands/SourceTable"),
  SpawnSummary: () => import("../../legacy/components/explorer/SpawnSummary"),
};

async function hydrateAll(): Promise<void> {
  const markers = document.querySelectorAll<HTMLElement>("[data-l2-island]");
  if (markers.length === 0) return;
  const [{ hydrateRoot }, { createElement }] = await Promise.all([import("react-dom/client"), import("react")]);
  for (const el of markers) {
    const name = el.dataset.l2Island!;
    const mod = await LOADERS[name]?.();
    const Component = mod?.[name] as Parameters<typeof createElement>[0] | undefined;
    if (!Component) continue;
    hydrateRoot(el, createElement(Component, JSON.parse(el.dataset.props ?? "{}")));
  }
}

const idle: (cb: () => void) => void =
  "requestIdleCallback" in window ? (cb) => window.requestIdleCallback(cb) : (cb) => setTimeout(cb, 1);
idle(() => void hydrateAll());
