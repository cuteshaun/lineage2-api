/**
 * Server-side replacements for the legacy client components that are nested
 * deep inside page templates (swapped in by the resolver plugin in
 * astro.config.mjs). Each renders its static HTML inside an island marker
 * that src/shims/hydrate.ts hydrates in the browser.
 *
 * PoC shortcut: Phase 3 should lift these to Astro `client:*` boundaries
 * instead of using a custom marker.
 */
import type { ReactNode } from "react";
import { SpawnSummary as LegacySpawnSummary } from "../../legacy/components/explorer/SpawnSummary";
import { SourceTable, type SourceTableProps } from "../islands/SourceTable";
import { sourcesArtifactUrl } from "../lib/build-data";

function Island({ name, props, children }: { name: string; props: unknown; children: ReactNode }) {
  return (
    <div data-l2-island={name} data-props={JSON.stringify(props)}>
      {children}
    </div>
  );
}

/** "Show more" sources: reads a static JSON artifact instead of the API. */
export function PaginatedItemSourceTable(props: {
  chronicle: string;
  initialSources: SourceTableProps["initialSources"];
  total: number;
  limit: number;
  fetchUrl: string;
  emptyMessage: string;
}) {
  const islandProps: SourceTableProps = {
    chronicle: props.chronicle,
    initialSources: props.initialSources,
    total: props.total,
    pageSize: props.limit,
    artifactUrl: sourcesArtifactUrl(props.fetchUrl),
    emptyMessage: props.emptyMessage,
  };
  if (!islandProps.artifactUrl) return <SourceTable {...islandProps} />; // nothing to load: stays static
  return (
    <Island name="SourceTable" props={islandProps}>
      <SourceTable {...islandProps} />
    </Island>
  );
}

export function SpawnSummary(props: Parameters<typeof LegacySpawnSummary>[0]) {
  return (
    <Island name="SpawnSummary" props={props}>
      <LegacySpawnSummary {...props} />
    </Island>
  );
}
